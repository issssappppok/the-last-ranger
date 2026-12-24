import * as THREE from 'three';
import { mat } from './glsl';

/** Living things: lofted bodies with a handful of bones, one shader for fur, cloth, skin and feathers. */
export const NB = 18;
export type C3 = [number, number, number];
export const enum K { Fur, Cloth, Skin, Eye, Feather, Horn, Leather, Leaf, Decid, Wood, Metal, Glow, Glass, Hand }
export interface Ring { p: number[]; rx: number; ry: number; top: C3; bot?: C3; b?: number; b2?: number; w?: number; k?: K; sh?: number; }

export class Hide {
  p: number[] = []; c: number[] = []; b: number[] = []; i: number[] = []; private n = 0; constructor(public scale = 1) {}
  v(x: number, y: number, z: number, c: C3, k: number, b: number, b2: number, w: number) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2], k); this.b.push(b, b2, w, 0); return this.p.length / 3 - 1; }
  /** Ellipses along a path. Colour runs from `bot` underneath to `top` above. `sh` makes a shaggy outline. */
  loft(R: Ring[], seg = 10, cap: [boolean, boolean] = [true, true], up?: number[]) {
    const T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), U = new THREE.Vector3(), ids: number[][] = [];
    R.forEach((r, k) => {
      const a = R[Math.max(0, k - 1)].p, b = R[Math.min(R.length - 1, k + 1)].p; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (up) U.set(up[0], up[1], up[2]); else if (Math.abs(T.y) > 0.86) U.set(0, 0, -Math.sign(T.y) || -1); else U.set(0, 1, 0); X.crossVectors(U, T).normalize(); Y.crossVectors(T, X); const row: number[] = [];
      for (let s = 0; s < seg; s++) { const q = (s + (k % 2) * 0.5) / seg * 6.28318, c = Math.cos(q), d = Math.sin(q), h = 1 + (r.sh ?? 0) * (((this.n * 0.618 + s * 0.377 + k * 0.731) % 1) - 0.35), m = Math.min(1, Math.max(0, d * 0.75 + 0.42)), bt = r.bot ?? r.top, col: C3 = [bt[0] + (r.top[0] - bt[0]) * m, bt[1] + (r.top[1] - bt[1]) * m, bt[2] + (r.top[2] - bt[2]) * m]; row.push(this.v(r.p[0] + (X.x * c * r.rx + Y.x * d * r.ry) * h, r.p[1] + (X.y * c * r.rx + Y.y * d * r.ry) * h, r.p[2] + (X.z * c * r.rx + Y.z * d * r.ry) * h, col, r.k ?? K.Fur, r.b ?? 0, r.b2 ?? r.b ?? 0, r.w ?? 0)); } ids.push(row); this.n++;
    });
    for (let k = 0; k < R.length - 1; k++) for (let s = 0; s < seg; s++) { const n = (s + 1) % seg, a = ids[k][s], b = ids[k][n], c = ids[k + 1][n], d = ids[k + 1][s]; if (k % 2) this.i.push(a, b, d, b, c, d); else this.i.push(a, b, c, a, c, d); }
    for (const e of [0, 1]) if (cap[e]) { const r = R[e ? R.length - 1 : 0], row = ids[e ? R.length - 1 : 0], o = this.v(r.p[0], r.p[1], r.p[2], r.top, r.k ?? K.Fur, r.b ?? 0, r.b2 ?? r.b ?? 0, r.w ?? 0); for (let s = 0; s < seg; s++) { const n = (s + 1) % seg; e ? this.i.push(row[s], row[n], o) : this.i.push(row[n], row[s], o); } }
    return this;
  }
  /** Same shape on the other side of the body, with bones moved over. */
  mirror(from: number, map: (b: number) => number) { const n0 = from, n1 = this.p.length / 3, i1 = this.i.length; void i1; const off = n1 - n0; for (let k = n0; k < n1; k++) { this.p.push(-this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]); this.c.push(...this.c.slice(k * 4, k * 4 + 4)); this.b.push(map(this.b[k * 4]), map(this.b[k * 4 + 1]), this.b[k * 4 + 2], 0); } const src = this.i.filter((v) => v >= n0 && v < n1); for (let k = 0; k < src.length; k += 3) this.i.push(src[k] + off, src[k + 2] + off, src[k + 1] + off); }
  ball(p: number[], r: number | number[], c: C3, b: number, k: K = K.Eye, seg = 8) { const q = Array.isArray(r) ? r : [r, r, r], R: Ring[] = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; R.push({ p: [p[0], p[1] - Math.cos(a) * q[1], p[2]], rx: Math.max(0.0005, Math.sin(a) * q[0]), ry: Math.max(0.0005, Math.sin(a) * q[2]), top: c, b, k }); } return this.loft(R, seg, [false, false]); }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 4)); g.setIndex(this.i); g.computeVertexNormals(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 3.2); return g; }
}

const SK = /* glsl */`uniform mat4 uB[${NB}]; attribute vec4 aB; mat4 bone(){ return uB[int(aB.x+.5)]*(1.-aB.z)+uB[int(aB.y+.5)]*aB.z; } `;
const SVS = SK + /* glsl */`attribute vec4 aC; varying vec3 vP, vN, vR; varying vec4 vC; void main(){ mat4 m=modelMatrix*bone(); vec4 w=m*vec4(position,1.); vP=w.xyz; vN=mat3(m)*normal; vR=position; vC=aC; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const SFS = /* glsl */`uniform vec4 uTint, uFx; varying vec3 vP, vN, vR; varying vec4 vC;
void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float k=floor(vC.w+.5); vec3 c=mix(vC.rgb,vec3(.62,.63,.64)*(.75+.6*vC.rgb),uTint.w); c*=uTint.rgb; float rough=.95, tr=0.; vec3 V=normalize(uCam-vP);
  if(k<.5){ float f=vn3(vR*vec3(70.,34.,26.)*uFx.y), g=vn3(vR*vec3(19.,13.,9.)*uFx.y); c*=.6+.5*f+.32*g; N=normalize(N+(vec3(f,g,vn3(vR.zxy*44.*uFx.y))-.5)*.62); tr=.25; }
  else if(k<1.5){ float w=.5+.5*sin(vR.x*520.)*sin(vR.y*520.+vR.z*380.), g=vn3(vR*9.), f=vn3(vR*vec3(26.,7.,26.)); c*=(.74+.2*w+.28*g)*(.8+.4*f); N=normalize(N+(vec3(f,g,vn3(vR.zxy*14.))-.5)*.5); }
  else if(k<2.5){ float g=vn3(vR*46.); c*=.84+.3*g; tr=.5; rough=.8; N=normalize(N+vec3(0.,.22,0.)); }
  else if(k<3.5){ rough=.2; }
  else if(k<4.5){ float f=vn3(vR*vec3(150.,20.,34.)); c*=.55+.9*f; rough=.52; }
  else if(k<5.5){ c*=.8+.4*vn3(vR*60.); rough=.75; }
  else if(k<6.5){ c*=.75+.5*vn3(vR*30.); rough=.62; }
  else if(k<8.5){ if(k>7.5){ if(h31(floor(vR*13.+.5))>uEnv.z*1.06) discard; c=mix(c,vec3(.3,.17,.03),uEnv.w*.85); } c*=.72+.56*vn3(vR*31.); tr=.62; rough=.78; }
  else if(k<9.5){ float g=vn3(vR*vec3(38.,5.,38.)), f=vn3(vR*110.); c*=.55+.6*g+.3*f; N=normalize(N+(vec3(g,f,vn3(vR.zxy*40.))-.5)*.5); }
  else if(k<10.5){ float g=vn3(vR*24.); c*=.72+.5*g; rough=.3+.35*g; }
  else if(k<11.5){ gl_FragColor=vec4(vC.rgb*(.06+uFx.w*4.),1.); return; }
  else if(k>12.5){ float g=vn3(vR*70.), f=vn3(vR*260.); c*=.88+.14*g+.1*f; N=normalize(N+(vec3(f,g,vn3(vR.zxy*210.))-.5)*.16); tr=.32; rough=.84; }
  else { vec3 V2=normalize(uCam-vP); float fr=.05+.95*pow(clamp(1.-dot(N,V2),0.,1.),4.); gl_FragColor=vec4(mix(c*.4*uAmbUp,skyGrad(reflect(-V2,N)),fr)+vC.rgb*uFx.w*1.6,1.); return; }
  float wet=uEnv.y*uFx.z; c*=1.-.32*wet; rough=mix(rough,.62,wet*.7); float gh=vP.y-hgt(vP.xz); float ao=mix(.5,1.,smoothstep(-.02,.55,gh)); float can=canopy(vP.xz); ao*=mix(1.,.62,can)*mix(.72,1.,smoothstep(-.9,.5,N.y)); float rm=room(vP); ao*=1.-rm;
  c=mix(c,vec3(.72,.77,.84),uFx.x*smoothstep(.55,.95,N.y+.5*(vn3(vR*21.)-.5))); if(k<3.5&&k>2.5) c=vC.rgb;
  float rim=pow(clamp(1.-dot(N,V),0.,1.),3.); vec3 lp=vP;
#ifdef NEAR
  { vec3 dl=vP-uLP[0].xyz; float ll=length(dl); lp=uLP[0].xyz+dl/max(ll,.01)*max(ll,1.05); }
#endif
  vec3 o=shade(c*(1.+(k<.5?.55:.12)*rim),N,lp,rough,tr,ao,keyShadow(vP,normalize(vN),1.2)); if(k>2.5&&k<3.5&&uFx.w>0.) o+=vec3(.75,.95,.45)*uFx.w; if(rm>0.) o+=c*winLight(vP,N)*rm; gl_FragColor=vec4(o,1.); }`;
const SHV = SK + 'void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*bone()*vec4(position,1.); }';
/** One body on the stage. Bones are written straight into the uniform. */
export class Actor {
  mesh: THREE.Mesh; shadow: THREE.Mesh; bones: THREE.Matrix4[]; m: THREE.ShaderMaterial; on = false; seen = 0; kind = ''; s: Record<string, number> = {};
  constructor(public geo: THREE.BufferGeometry, fur = 1) { this.bones = Array.from({ length: NB }, () => new THREE.Matrix4()); const uB = { value: this.bones }; this.m = mat(SVS, SFS, { uB, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, fur, 1, 0) } }, { side: THREE.DoubleSide }); const sm = mat(SHV, 'void main(){ gl_FragColor=vec4(1.); }', { uB }, { side: THREE.DoubleSide }); this.mesh = new THREE.Mesh(geo, this.m); this.shadow = new THREE.Mesh(geo, sm); this.mesh.matrixAutoUpdate = this.shadow.matrixAutoUpdate = false; }
  get tint(): THREE.Vector4 { return this.m.uniforms.uTint.value; } get fx(): THREE.Vector4 { return this.m.uniforms.uFx.value; }
  show(v: boolean) { this.on = v; this.mesh.visible = v; this.shadow.visible = v; }
  place(x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, s = 1) { E.set(pitch, yaw, roll, 'YXZ'); Q.setFromEuler(E); this.mesh.matrix.compose(V1.set(x, y, z), Q, V2.set(s, s, s)); this.shadow.matrix.copy(this.mesh.matrix); this.mesh.matrixWorldNeedsUpdate = true; this.shadow.matrixWorldNeedsUpdate = true; }
}
const E = new THREE.Euler(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), QA = new THREE.Quaternion(), S1 = new THREE.Vector3();
/** Bone = parent · move to joint · turn · move back. */
export function joint(out: THREE.Matrix4, parent: THREE.Matrix4 | null, j: number[], rx: number, ry = 0, rz = 0, s = 1) { E.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(E); A.compose(V1.set(j[0], j[1], j[2]), Q, V2.set(s, s, s)); B.makeTranslation(-j[0], -j[1], -j[2]); A.multiply(B); if (parent) out.multiplyMatrices(parent, A); else out.copy(A); return out; }
/** Removes scale that a parent passed on. */
export function unscale(m: THREE.Matrix4, j: number[], k: number) { if (k === 1) return; B.makeTranslation(j[0], j[1], j[2]).scale(S1.set(1 / k, 1 / k, 1 / k)); A.makeTranslation(-j[0], -j[1], -j[2]); m.multiply(B).multiply(A); }
const P0 = new THREE.Vector3(), P1 = new THREE.Vector3();
/** Three-part leg in the fore-and-aft plane. J: hip, knee, hock, foot at rest. F: where the foot should be, in body space. ca: extra turn of the lowest bone. */
export function leg(bones: THREE.Matrix4[], at: number, parent: THREE.Matrix4, J: number[][], F: number[], ca: number, roll = 0) {
  const [h, k, o, f] = J; P0.set(h[0], h[1], h[2]).applyMatrix4(parent); const cz = o[2] - f[2], cy = o[1] - f[1], c = Math.cos(ca), s = Math.sin(ca); let hy = F[1] + cy * c - cz * s, hz = F[2] + cy * s + cz * c;
  const L1 = Math.hypot(k[1] - h[1], k[2] - h[2]), L2 = Math.hypot(o[1] - k[1], o[2] - k[2]); let dy = hy - P0.y, dz = hz - P0.z, d = Math.hypot(dy, dz) || 1e-4; const mx = (L1 + L2) * 0.996, mn = Math.abs(L1 - L2) * 1.05 + 0.01; if (d > mx) { hy = P0.y + dy / d * mx; hz = P0.z + dz / d * mx; d = mx; } else if (d < mn) { hy = P0.y + dy / d * mn; hz = P0.z + dz / d * mn; d = mn; } dy = hy - P0.y; dz = hz - P0.z;
  const side = Math.sign((k[2] - h[2]) * (o[1] - h[1]) - (k[1] - h[1]) * (o[2] - h[2])) || 1, a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), base = Math.atan2(dz, dy), kd = base + side * a, ky = P0.y + Math.cos(kd) * L1, kz = P0.z + Math.sin(kd) * L1; // direction measured from +y towards +z
  const r1 = kd - Math.atan2(k[2] - h[2], k[1] - h[1]), r2 = Math.atan2(hz - kz, hy - ky) - Math.atan2(o[2] - k[2], o[1] - k[1]); const x = F[0] - f[0];
  put(bones[at], h, [P0.x, P0.y, P0.z], r1, roll); put(bones[at + 1], k, [P0.x + x * 0.4, ky, kz], r2, roll * 0.6); put(bones[at + 2], o, [P0.x + x * 0.8, hy, hz], ca, 0); void P1;
}
function put(m: THREE.Matrix4, rest: number[], to: number[], rx: number, rz: number) { E.set(rx, 0, rz, 'YXZ'); Q.setFromEuler(E); m.compose(V1.set(to[0], to[1], to[2]), Q, V2.set(1, 1, 1)); B.makeTranslation(-rest[0], -rest[1], -rest[2]); m.multiply(B); }
export const nil = (m: THREE.Matrix4) => m.makeScale(1e-5, 1e-5, 1e-5);
export { QA };
