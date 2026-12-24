import { HIDDEN } from '../world/structures';
import * as THREE from 'three';
import { clamp } from '../core/math';
import type { World } from '../world/world';
import { Atmos, SkyState, defaultSky } from './atmos';
import { FS, G, VS_FS, rawMat } from './glsl';
import { Post, PU } from './post';
import { PRU, Props } from './props';
import { TSHADOW_FS, makeSky } from './sky';
import { TerrainMesh } from './terrainMesh';
import { Tex, makeTextures } from './textures';
import { Vegetation, VegOpts } from './vegetation';
import { WU, Water } from './water';

export interface Quality { name: string; scale: number; min: number; sh0: number; sh1: number; volDiv: number; steps: number; taa: boolean; refl: number; lod: number; tex: number; parts: number; /** rays for the shade in corners, soft shadows, steps into the ground */ ao: number; soft: boolean; pom: number; veg: VegOpts; }
export const QUALITY: Record<string, Quality> = {
  low: { name: 'Low', scale: 0.75, min: 0.45, sh0: 1024, sh1: 512, volDiv: 4, steps: 10, taa: true, refl: 0, lod: 40, tex: 256, parts: 0.4, ao: 0, soft: false, pom: 0, veg: { fine: false, r0: 20, r1: 62, under: 22, density: 0.5, impCell: 96, shadowR: 42 } },
  medium: { name: 'Medium', scale: 0.9, min: 0.5, sh0: 1536, sh1: 1024, volDiv: 3, steps: 14, taa: true, refl: 0.33, lod: 52, tex: 512, parts: 0.7, ao: 8, soft: true, pom: 8, veg: { fine: true, r0: 27, r1: 84, under: 32, density: 0.95, impCell: 128, shadowR: 70 } },
  high: { name: 'High', scale: 1, min: 0.55, sh0: 2048, sh1: 1024, volDiv: 2.5, steps: 18, taa: true, refl: 0.5, lod: 62, tex: 1024, parts: 1, ao: 12, soft: true, pom: 14, veg: { fine: true, r0: 34, r1: 106, under: 42, density: 1.4, impCell: 128, shadowR: 95 } },
  ultra: { name: 'Ultra', scale: 1, min: 0.7, sh0: 3072, sh1: 2048, volDiv: 2, steps: 26, taa: true, refl: 0.5, lod: 84, tex: 1024, parts: 1.4, ao: 20, soft: true, pom: 24, veg: { fine: true, r0: 44, r1: 140, under: 56, density: 1.7, impCell: 192, shadowR: 120 } },
};
export class Renderer {
  gl: THREE.WebGLRenderer; scene = new THREE.Scene(); shadowScene = new THREE.Scene(); fx = new THREE.Scene(); falling = new THREE.Scene(); camera = new THREE.PerspectiveCamera(68, 1.6, 0.06, 4200); post = new Post(); atmos = new Atmos(); tex: Tex; terrain: TerrainMesh; veg: Vegetation; water: Water; sky: THREE.Mesh; props: Props;
  sh: THREE.WebGLRenderTarget[] = []; shCam = [new THREE.OrthographicCamera(), new THREE.OrthographicCamera()]; tsRT: THREE.WebGLRenderTarget; ts: FS; tsDir = new THREE.Vector3(9, 9, 9); refl: THREE.WebGLRenderTarget | null = null; reflCam = new THREE.PerspectiveCamera();
  frame = 0; scale = 1; q: Quality; sky0: SkyState = defaultSky(); time = 0; stats = { calls: 0, tris: 0, cpu: 0 }; inside = 0; localLum = 0; /** things a lake must not show */ noRefl: THREE.Object3D[] = []; shadowHooks: (() => void)[] = []; cssW = 1280; cssH = 720; dpr = 1; reflOn = true; capQueue = 0; lastCap = { leaf: 1, autumn: 0, snow: 0 };
  constructor(canvas: HTMLCanvasElement, public world: World, quality: string, lazy = false) { this.canvas = canvas; this.q = QUALITY[quality] || QUALITY.medium; if (!lazy) for (const _ of this.stages()) void _; }
  canvas: HTMLCanvasElement;
  /** The same set-up in steps, so a loading screen can breathe between them. */
  *stages(): Generator<[number, string]> {
    const canvas = this.canvas, world = this.world;
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false }); gl.autoClear = true; gl.info.autoReset = false; gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.sortObjects = true; gl.setClearColor(0x000000, 1); gl.debug.checkShaderErrors = true;
    yield [0.05, 'Mixing colours']; this.tex = makeTextures(gl, this.q.tex); yield [0.3, 'Laying the ground']; WU.uGnd.value = this.tex.ground; this.terrain = new TerrainMesh(gl, world.terrain, world.biome, this.tex); this.scene.add(this.terrain.mesh);
    this.tsRT = new THREE.WebGLRenderTarget(256, 256, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.ts = new FS(rawMat(VS_FS, TSHADOW_FS, { uH: G.uHgt, uDir: G.uKeyDir })); G.uTSh.value = this.tsRT.texture;
    yield [0.4, 'Hanging needles']; this.makeShadows(); this.veg = new Vegetation(gl, world.terrain, world.biome, world.trees, this.tex, this.q.veg); this.scene.add(this.veg.group, this.veg.far); this.shadowScene.add(this.veg.shadow, this.veg.shadowN);
    yield [0.8, 'Carrying in the furniture']; this.props = new Props(gl, this.tex, world.structs, world.caves); this.scene.add(this.props.group); this.shadowScene.add(this.props.shadow); world.caves.forEach((c, i) => this.terrain.holes.value[i].fromArray(c.hole)); for (const t of HIDDEN) this.props.show(t, false);
    yield [0.92, 'Letting the water in']; this.water = new Water(world.terrain, world.trees.rocks); this.scene.add(this.water.group); this.sky = makeSky(); this.scene.add(this.sky); this.scene.matrixWorldAutoUpdate = true; this.applyQuality(); yield [1, 'Ready'];
  }
  /** Compiles everything that can come into view later, side by side where the driver can. */
  async warm() {
    const c = this.camera, S = [this.scene, this.shadowScene, this.fx, this.falling]; c.updateMatrixWorld(); if (this.gl.extensions.has('KHR_parallel_shader_compile')) { await Promise.all(S.map((s) => this.gl.compileAsync(s, c))); return; }
    /* cannot be asked in the background here: one after the other, with a breath in between */ for (const s of S) this.gl.compile(s, c); const g = this.gl.getContext(); for (const p of this.gl.info.programs ?? []) { g.getProgramParameter((p as any).program, g.LINK_STATUS); await new Promise((r) => setTimeout(r)); }
  }
  private makeShadows() {
    for (const s of this.sh) { s.depthTexture?.dispose(); s.dispose(); } this.sh = [this.q.sh0, this.q.sh1].map((n) => { const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(n, n, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); });
    for (const t of this.sh) { this.gl.setRenderTarget(t); this.gl.clear(true, true, false); } this.gl.setRenderTarget(null); G.uSh0.value = this.sh[0].depthTexture; G.uSh1.value = this.sh[1].depthTexture; G.uShP.value.set(1.7 / this.q.sh0, 1.4 / this.q.sh1, 100, 1); this.frame = 0;
  }
  applyQuality(name?: string) { if (name && QUALITY[name]) { this.q = QUALITY[name]; this.makeShadows(); this.veg.setRanges(this.q.veg); } this.post.aoN = this.q.ao; G.uSoft.value = this.q.soft ? 1 : 0; G.uPom.value = this.q.pom; this.terrain.uR0.value = this.q.lod; this.scale = this.q.scale; this.refl?.dispose(); this.refl = null; this.resize(this.cssW, this.cssH, this.dpr); }
  resize(w: number, h: number, dpr = 1) { this.cssW = w; this.cssH = h; this.dpr = dpr; this.gl.setPixelRatio(1); const W = Math.round(w * dpr), H = Math.round(h * dpr); this.gl.setSize(W, H, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); const iw = Math.max(320, Math.round(W * this.scale / 2) * 2), ih = Math.max(180, Math.round(H * this.scale / 2) * 2); this.post.size(iw, ih, this.q.volDiv); }
  setScale(s: number) { s = clamp(Math.round(s * 20) / 20, this.q.min, this.q.scale); if (Math.abs(s - this.scale) < 0.01) return; this.scale = s; this.resize(this.cssW, this.cssH, this.dpr); }

  private shadowPass() {
    const dir = G.uKeyDir.value as THREE.Vector3, cp = this.camera.position, f = new THREE.Vector3(); this.camera.getWorldDirection(f); f.y = 0; f.normalize(); const L = [30, 118], on = this.atmos.keyLevel > 0.0004; if (!on) return;
    for (let i = 0; i < 2; i++) {
      if (i === 1 && this.frame % 4 !== 1 && this.frame > 3) continue; const R = L[i], c = this.shCam[i], n = this.sh[i].width, up = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, dir).normalize(), y = new THREE.Vector3().crossVectors(dir, x); const t = cp.clone().addScaledVector(f, R * 0.55); const tx = R * 2 / n, a = Math.round(t.dot(x) / tx) * tx, b = Math.round(t.dot(y) / tx) * tx, d = t.dot(dir); const o = new THREE.Vector3().addScaledVector(x, a).addScaledVector(y, b).addScaledVector(dir, d);
      c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 420; c.position.copy(o).addScaledVector(dir, 200); c.up.copy(up); c.lookAt(o); c.updateMatrixWorld(); c.updateProjectionMatrix(); for (const h of this.shadowHooks) h(); this.veg.shadow.visible = i === 1; this.veg.shadowN.visible = i === 0; if (i === 0) this.veg.castNear(c);
      this.gl.setRenderTarget(this.sh[i]); this.gl.clear(false, true, false); this.gl.autoClear = false; this.gl.render(this.shadowScene, c); this.gl.autoClear = true;
      const m = (i ? G.uShM1 : G.uShM0).value; m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    }
  }
  private reflection() {
    const c = this.camera, F = c.getWorldDirection(new THREE.Vector3()), L = Math.hypot(F.x, F.z) || 1, d = Math.hypot(c.position.x - 330, c.position.z - 560), rv = this.water.mirror(c.position.x, c.position.z, F.x / L, F.z / L), lakeY = G.uWaterY.value, y = rv !== null && rv > lakeY + 0.35 && c.position.y > rv + 0.15 ? rv : lakeY; if (this.frame % 2 === 0 || this.frame < 5) WU.uReflY.value = y; this.reflOn = this.q.refl > 0 && (d < 640 || y !== lakeY) && G.uLakeIce.value < 0.5; WU.uReflOn.value = this.reflOn ? 1 : 0; if (!this.reflOn) return;
    const w = Math.max(64, Math.round(this.post.w * this.q.refl)), h = Math.max(36, Math.round(this.post.h * this.q.refl)); if (!this.refl || this.refl.width !== w || this.refl.height !== h) { this.refl?.dispose(); const rd = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); rd.minFilter = rd.magFilter = THREE.NearestFilter; this.refl = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: rd }); WU.uRefl.value = this.refl.texture; WU.uReflZ.value = rd; }
    if (this.frame % 2 && this.frame > 4) return;
    const r = this.reflCam; r.copy(c, false); const M = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); r.matrixAutoUpdate = false; r.matrixWorldAutoUpdate = false; r.matrixWorld.copy(M).multiply(c.matrixWorld); r.matrixWorldInverse.copy(r.matrixWorld).invert(); r.projectionMatrix.copy(c.projectionMatrix);
    // oblique near plane so nothing under the water shows
    const P = new THREE.Vector4(0, 1, 0, -y + 0.12).applyMatrix4(r.matrixWorld.clone().transpose()), p = r.projectionMatrix, e = p.elements, q = new THREE.Vector4((Math.sign(P.x) + e[8]) / e[0], (Math.sign(P.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]), k = 2 / P.dot(q); e[2] = P.x * k; e[6] = P.y * k; e[10] = P.z * k + 1; e[14] = P.w * k; r.projectionMatrixInverse.copy(p).invert(); WU.uReflInv.value.copy(r.matrixWorld).multiply(r.projectionMatrixInverse);
    const vis = [this.veg.group.visible, this.water.group.visible, this.sky.visible], nr = this.noRefl.map((o) => o.visible); for (const o of this.noRefl) o.visible = false; this.veg.group.visible = false; this.water.group.visible = false; this.sky.visible = false; const im = this.veg.impR.value.clone(); this.veg.impR.value.set(12, 20); const cam0 = G.uCam.value.clone(); for (const ch of this.veg.chunks) { (ch as any).pv = ch.mesh.visible; const dd = Math.hypot(ch.x - c.position.x, ch.z - c.position.z); ch.mesh.visible = dd < 900 && (ch as any).n > 0; }
    this.gl.getContext().frontFace(this.gl.getContext().CW); const al = this.gl.getClearAlpha(); this.gl.setClearColor(0, 0); this.gl.setRenderTarget(this.refl); this.gl.clear(); (this.terrain.mat as any).side = THREE.BackSide; this.gl.render(this.scene, r); (this.terrain.mat as any).side = THREE.FrontSide; this.gl.setClearColor(0, al); this.gl.getContext().frontFace(this.gl.getContext().CCW);
    for (const ch of this.veg.chunks) ch.mesh.visible = (ch as any).pv; this.veg.impR.value.copy(im); [this.veg.group.visible, this.water.group.visible, this.sky.visible] = vis; this.noRefl.forEach((o, i) => (o.visible = nr[i])); G.uCam.value.copy(cam0);
    WU.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(r.matrixWorldInverse);
  }
  /** Windows that light the room the player is in: position and area. */
  setWindows(l: number[][]) { PRU.uWin.value.forEach((v, i) => l[i] ? v.fromArray(l[i]) : v.set(0, 0, 0, 0)); }
  /** How closed the crowns are overhead, 0..1; eyes adapt to the shade of a forest. */
  canopyHere() { const p = this.camera.position, B = this.world.biome, l = G.uEnv.value.z; let s = 0; for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) { const i = B.idx(p.x + a, p.z + b) * 2; s += Math.min(1, B.canopy[i] / 255 + B.canopy[i + 1] / 255 * (0.18 + 0.82 * l)); } return s / 5; }
  /** Draws one frame. `s` is the sky state, dt real seconds. */
  render(s: SkyState, dt: number) {
    const t0 = performance.now(), c = this.camera; this.time += dt; this.frame++; G.uTime.value = this.time; { const w = G.uWind.value, d = G.uDrift.value; d.x = (d.x + 0.05 * w.x * w.z * dt) % 8192; d.y = (d.y + 0.05 * w.y * w.z * dt) % 8192; } G.uEnv2.value.w = this.q.taa ? this.frame % 32 : 0; this.gl.info.reset(); c.updateMatrixWorld(); G.uCam.value.setFromMatrixPosition(c.matrixWorld); this.atmos.apply(s, dt, this.localLum, this.inside, true, this.canopyHere()); PU.uExpo.value = this.atmos.expo * this.atmos.bias * (1.4 - 0.34 * this.atmos.night); PU.uGrade.value.z = Math.max(this.atmos.night, 0.12);
    this.water.lift.value = s.river; this.water.flow.value = s.flow; this.water.sLift.value = s.stream; this.water.sFlow.value = s.flow; this.water.phase.value = (this.water.phase.value + dt * Math.max(0.12, s.flow)) % 3600; for (const m of this.water.streams) m.visible = s.stream > 0.03; this.water.lake.position.y = s.waterY; this.water.lake.updateMatrixWorld();
    if (this.tsDir.angleTo(G.uKeyDir.value) > 0.006) { this.tsDir.copy(G.uKeyDir.value); this.ts.render(this.gl, this.tsRT); }
    const lc = this.lastCap, dl = Math.abs(lc.leaf - s.leaf), da = Math.abs(lc.autumn - s.autumn), ds = Math.abs(lc.snow - s.snow); if (Math.max(dl, da, ds) > 0.25) { /* slept, or opened a page: the far trees must not stand in another season for a second */ this.lastCap = { leaf: s.leaf, autumn: s.autumn, snow: s.snow }; this.capQueue = 0; this.veg.captureAll(); } else if (this.capQueue === 0 && (dl > 0.07 || da > 0.07 || ds > 0.12)) { this.lastCap = { leaf: s.leaf, autumn: s.autumn, snow: s.snow }; this.capQueue = this.veg.kinds; } if (this.capQueue > 0 && this.frame % 3 === 0) { this.capQueue--; this.veg.captureNext(); }
    this.terrain.update(c); this.veg.update(c); this.shadowPass(); this.reflection();
    const vp = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.q.taa) { const h = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }; const k = this.frame % 8 + 1; c.projectionMatrix.elements[8] += (h(k, 2) - 0.5) * 2 / this.post.w; c.projectionMatrix.elements[9] += (h(k, 3) - 0.5) * 2 / this.post.h; }
    this.gl.setRenderTarget(this.post.main); this.gl.clear(); this.gl.render(this.scene, c); this.gl.autoClear = false; this.gl.render(this.fx, c); this.gl.autoClear = true; this.post.falling = this.falling; this.post.render(this.gl, c, vp, this.q.taa, this.q.steps); c.updateProjectionMatrix(); this.stats.calls = this.gl.info.render.calls; this.stats.tris = this.gl.info.render.triangles; this.stats.cpu = performance.now() - t0;
  }
}
