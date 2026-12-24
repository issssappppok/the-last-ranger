import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math';
import { Animal, Carcass, Kd } from '../sim/fauna';
import type { Game } from '../game';
import { G } from './glsl';
import { Gait, QUAD, poseQuad } from './beasts';
import { LOOKS, poseRaven, posePerson, personGeo, ravenGeo } from './folk';
import { Actor, C3, Hide, K, joint } from './skin';

const KIND = ['deer', 'wolf', 'bear', 'fox', 'hare', 'raven'], RANGE = [380, 420, 460, 200, 110, 300], RAD = [0.6, 0.4, 0.8, 0.25, 0.15, 0.1];
/** Ribs, a spine and a skull; what is left when everybody has eaten. */
function bonesGeo(): THREE.BufferGeometry {
  const h = new Hide(), c: C3 = [0.5, 0.46, 0.37], d: C3 = [0.34, 0.24, 0.16], tube = (l: number[][], r: number, r1 = r) => h.loft(l.map((p, i) => ({ p, rx: lerp(r, r1, i / (l.length - 1)), ry: lerp(r, r1, i / (l.length - 1)), top: c, bot: d, k: K.Horn })), 5); tube([[0, 0.1, 0.62], [0.02, 0.13, 0.3], [0, 0.14, -0.1], [0.03, 0.11, -0.45], [0.14, 0.06, -0.72]], 0.026, 0.02);
  for (let i = 0; i < 8; i++) { const z = 0.16 - i * 0.075, q = 1 - 0.05 * Math.abs(i - 3); for (const s of [-1, 1]) tube([[0, 0.14, z], [s * 0.1 * q, 0.2 * q + 0.05, z - 0.01], [s * 0.19 * q, 0.13, z - 0.03], [s * 0.2 * q, 0.02, z - 0.05]], 0.0105, 0.006); }
  h.loft([[-0.78, 0.05, 0.045], [-0.86, 0.075, 0.062], [-0.94, 0.066, 0.05], [-1.05, 0.045, 0.028], [-1.12, 0.03, 0.02]].map(([z, y, r]) => ({ p: [0.2, y, z], rx: r, ry: r * 0.8, top: c, bot: d, k: K.Horn })), 8); for (const [x, z, a] of [[0.35, 0.3, 0.6], [-0.4, 0.12, -0.9], [-0.28, -0.6, 1.8], [0.42, -0.25, 2.4]]) tube([[x, 0.03, z], [x + Math.cos(a) * 0.2, 0.035, z + Math.sin(a) * 0.2], [x + Math.cos(a) * 0.4, 0.025, z + Math.sin(a) * 0.4]], 0.018, 0.022); return h.build();
}
/** Everything alive that can be seen, and what it was before it was dead. */
export class Herd {
  group = new THREE.Group(); shadow = new THREE.Group(); private geos: Record<string, THREE.BufferGeometry> = {}; private free: Record<string, Actor[]> = {}; private live = new Map<string, Actor>(); private stamp = 0; private t = 0; /** lit pairs of eyes: x,y,z,strength */ eyes: number[][] = []; drawn = 0;
  constructor(public g: Game) {}
  private geo(k: string) { return (this.geos[k] ??= QUAD[k] ? QUAD[k].geo({}) : k === 'raven' ? ravenGeo() : k === 'bones' ? bonesGeo() : personGeo(LOOKS[k])); }
  /** Builds everything ahead of time so that nothing stutters on first sight. */
  warm() { for (const k of [...Object.keys(QUAD), 'raven', 'bones', ...Object.keys(LOOKS)]) if (k !== 'dog') this.geo(k); }
  private actor(id: string, kind: string): Actor { let a = this.live.get(id); if (a && a.kind !== kind) { this.drop(id); a = undefined; } if (!a) { a = this.free[kind]?.pop(); if (!a) { a = new Actor(this.geo(kind), kind === 'hare' ? 2.2 : kind === 'bear' ? 0.75 : 1); a.kind = kind; this.group.add(a.mesh); this.shadow.add(a.shadow); } a.s = {}; this.live.set(id, a); } a.seen = this.stamp; a.show(true); return a; }
  private drop(id: string) { const a = this.live.get(id); if (!a) return; a.show(false); (this.free[a.kind] ??= []).push(a); this.live.delete(id); }
  update(cam: THREE.PerspectiveCamera, dt: number) {
    const g = this.g, F = g.fauna; this.stamp++; this.t += dt; this.eyes.length = 0; this.drawn = 0; const c = cam.position, f = new THREE.Vector3(); cam.getWorldDirection(f); const spot = G.uSpP.value.w > 0, lan = G.uLP.value[0].w > 0, H = g.w.terrain, deep = g.wx.snow * 0.55;
    for (const a of F.a) { const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz); if (d > RANGE[a.k]) continue; if (d > 14 && (dx * f.x + dz * f.z) / d < 0.05) { continue; } if (a.k === Kd.Raven) this.bird('a' + a.id, a.x, a.y + 0, a.z, a, d, dt); else this.quad(a, d, dt, H, deep); if (a.k !== Kd.Raven && a.pose !== 'dead' && d < 90 && g.local.light < 0.3) this.eye(a, d, c, spot, lan); }
    for (const q of F.dead) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < 120) this.carcass(q, dt); }
    const k = g.knave; if (k.st !== 'unmet' && k.st !== 'gone') { const d = Math.hypot(k.x - c.x, k.z - c.z); if (d < 260) this.knave(d, dt); }
    for (const p of g.story.people.list) if (p.here && !p.hidden) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < 420) this.person(p, d, dt); }
    for (const [id, a] of this.live) if (a.seen !== this.stamp) this.drop(id);
  }
  private common(a: Actor, d: number) { this.drawn++; const w = this.g.wx; a.fx.x = clamp(w.snowing ? 0.5 : 0); a.fx.z = 1; a.shadow.visible = d < 90; }
  private quad(q: Animal, d: number, dt: number, H: { height(x: number, z: number): number }, deep: number) {
    const g = this.g, stag = q.k === Kd.Deer && q.sex === 'm' && g.time / 24 - q.born > 60, day = g.day, kind = q.k === Kd.Deer ? (stag ? (day > 14 && day < 57 ? 'antler' : 'stag') : 'deer') : KIND[q.k], a = this.actor('a' + q.id, kind), s = a.s, first = s.ph === undefined; if (first) { s.ph = q.phase; s.gz = q.pose === 'graze' ? 1 : 0; s.li = q.pose === 'lie' ? 1 : 0; s.up = 0; s.cr = 0; s.al = 0; s.p = 0; s.r = 0; s.v = q.v; s.y = q.y; }
    s.v = damp(s.v, q.v, 9, dt); const Q = QUAD[kind]; s.ph += s.v * dt / (Q.stride * lerp(1, 2.9, smooth(1.6, 9, s.v)) * q.size); const T = (k: string, on: boolean, r: number) => { s[k] = damp(s[k], on ? 1 : 0, r, dt); }; T('gz', q.pose === 'graze' && s.v < 1, 2.4); T('li', q.pose === 'lie' && s.v < 0.6, 1.8); T('up', q.pose === 'up', 2.6); T('cr', q.pose === 'crouch', 4); T('al', q.aware > 0.35 || q.st === 'alert' || Math.abs(q.look) > 0.1, 4);
    const sz = q.size * (g.time / 24 - q.born < 40 && q.k !== Kd.Hare && !q.tag ? lerp(0.5, 1, clamp((g.time / 24 - q.born) / 40)) : 1), fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), L = Math.abs(Q.fore[0][2] - Q.hind[0][2]) * sz, sink = Math.min(deep * (q.k === Kd.Hare || q.k === Kd.Fox ? 0.2 : 0.62), 0.28 * sz); let gr = [0, 0, 0, 0];
    if (d < 130) { const zf = -Q.fore[3][2] * sz, zh = -Q.hind[3][2] * sz, xs = 0.12 * sz, h0 = H.height(q.x + fx * zf, q.z + fz * zf), h1 = H.height(q.x + fx * zh, q.z + fz * zh); s.p = damp(s.p, Math.atan2(h0 - h1, L) * 0.85, 8, dt); s.yy = (h0 + h1) / 2; void xs; const hb = (z: number) => s.yy + Math.tan(s.p) * z; gr = [(h0 - hb(zf)) / sz, (h0 - hb(zf)) / sz, (h1 - hb(zh)) / sz, (h1 - hb(zh)) / sz]; } else s.yy = q.y;
    const base = q.k === Kd.Bear && s.v > 5 ? 0 : 0; const y = (Math.abs(q.y - s.yy) < 1.2 ? s.yy : q.y) - sink + base; a.place(q.x, y, q.z, q.yaw, s.p * (1 - s.li * 0.3), 0, sz);
    if (d < 140 || (this.stamp + q.id) % 3 === 0 || first) { const o: Gait = { v: s.v, ph: s.ph, gz: s.gz, li: s.li, up: s.up, cr: s.cr, dd: 0, al: s.al, look: q.look, lame: q.lame, t: this.t + q.id * 3.7, gr }; poseQuad(a, Q, o, kind); }
    const w = g.wx, win = smooth(38, 46, day) * smooth(59.5, 56, day); a.tint.set(1, 1, 1, 0); if (q.k === Kd.Deer) a.tint.set(lerp(1, 0.78, win), lerp(1, 0.92, win), lerp(1, 1.12, win), 0); if (q.k === Kd.Hare) a.tint.w = clamp(win * 0.9 + 0.3 * smooth(34, 38, day) * (1 - win)); if (q.k === Kd.Wolf) { const v = 0.8 + 0.42 * ((q.id * 0.618) % 1); a.tint.set(v, v * 0.985, v * 0.95, 0); } void w; this.common(a, d);
  }
  private eye(a: Animal, d: number, c: THREE.Vector3, spot: boolean, lan: boolean) { const Q = this.live.get('a' + a.id); if (!Q) return; let k = 0; const h = new THREE.Vector3(0, QUAD[Q.kind].J[3][1], QUAD[Q.kind].J[3][2] - 0.1 * QUAD[Q.kind].J[0][1]).applyMatrix4(Q.bones[3]).applyMatrix4(Q.mesh.matrix); const to = new THREE.Vector3().subVectors(h, c).normalize(), face = wrapPi(Math.atan2(-(c.x - a.x), -(c.z - a.z)) - a.yaw - a.look); if (Math.abs(face) > 1.1) return; if (spot) { const sd = G.uSpD.value, ca = to.x * sd.x + to.y * sd.y + to.z * sd.z; k = Math.max(k, smooth(sd.w, sd.w + 0.05, ca) * smooth(90, 20, d) * 1.4); } if (lan) k = Math.max(k, smooth(26, 5, d) * 0.7); if (k > 0.03) this.eyes.push([h.x, h.y, h.z, k * (1 - Math.abs(face) * 0.5), a.k === Kd.Deer || a.k === Kd.Hare ? 0 : 1]); }
  private bird(id: string, x: number, y: number, z: number, q: { yaw: number; v: number; pose: string; look: number; phase: number; id?: number }, d: number, dt: number) {
    const a = this.actor(id, 'raven'), s = a.s; if (s.f === undefined) { s.f = q.pose === 'fly' ? 1 : 0; s.ph = (q.id ?? 1) * 0.37; s.tl = 0; s.yaw = q.yaw; s.pk = 0; } const fly = q.pose === 'fly'; s.f = damp(s.f, fly ? 1 : 0, fly ? 9 : 6, dt); s.ph += dt * (fly ? 3.1 + 2.2 * smooth(6, 1, q.v) : 0); const dy = wrapPi(q.yaw - s.yaw); s.yaw = q.yaw; s.tl = damp(s.tl, clamp(dt > 0 ? dy / dt * 0.35 : 0, -0.7, 0.7) * s.f, 4, dt); const pk = q.pose === 'graze' ? Math.max(0, Math.sin(this.t * 2.3 + (q.id ?? 0))) : 0; s.pk = damp(s.pk, pk, 9, dt); a.place(x, y, z, q.yaw, 0, 0, 1.12);
    if (d < 120 || this.stamp % 2 === 0) poseRaven(a, { fly: s.f, ph: s.ph, v: q.v, t: this.t + (q.id ?? 0) * 1.7, look: Math.sin(this.t * 0.5 + (q.id ?? 0) * 2) * 0.8, peck: s.pk, hop: 0, tilt: s.tl, caw: 0, splint: false, hurt: false, dead: false, fluff: this.g.wx.temp < -4 ? 1 : 0 }); this.common(a, d);
  }
  private knave(d: number, dt: number) {
    const k = this.g.knave, a = this.actor('knave', 'raven'), s = a.s; if (s.f === undefined) { s.f = 0; s.tl = 0; s.lk = 0; s.cw = 0; s.pk = 0; } s.f = damp(s.f, k.mode === 'fly' ? 1 : 0, 8, dt); s.cw = damp(s.cw, k.say && k.say.k !== 'none' ? 0.5 + 0.5 * Math.sin(this.t * 13) : 0, 14, dt); const p = this.g.p, want = d < 9 ? clamp(wrapPi(Math.atan2(-(p.x - k.x), -(p.z - k.z)) - k.yaw), -1.6, 1.6) * (Math.sin(this.t * 0.9) > -0.5 ? 1 : 0.2) : Math.sin(this.t * 0.4) * 0.9; s.lk = damp(s.lk, want, 7, dt);
    a.place(k.x, k.y, k.z, k.yaw, 0, 0, 1.18); poseRaven(a, { fly: s.f, ph: k.phase, v: k.v, t: this.t, look: s.lk, peck: 0, hop: k.hop, tilt: 0, caw: s.cw, splint: k.st === 'splint', hurt: k.st === 'hurt', dead: k.st === 'dead', fluff: this.g.wx.temp < -4 || k.food < 0.15 ? 1 : 0 }); this.common(a, d);
  }
  private carcass(q: Carcass, dt: number) {
    const H = this.g.w.terrain, bones = q.meat / q.full < 0.16, y = H.height(q.x, q.z), sz = [1, 0.95, 1.05, 1, 1, 1][q.k] * (q.full < [62, 30, 110, 5, 2.6, 0.8][q.k] * 0.5 ? 0.55 : 1);
    if (bones) { const a = this.actor('c' + q.id, 'bones'); if (a.s.set !== 1) { a.s.set = 1; for (const b of a.bones) b.identity(); } a.place(q.x, y - 0.02, q.z, q.yaw, 0, 0, [1, 0.62, 1.5, 0.36, 0.26, 0.16][q.k] * sz); a.tint.set(1, 1, 1, 0); this.common(a, 60); return; }
    if (q.k === Kd.Raven) { const a = this.actor('c' + q.id, 'raven'); a.place(q.x, y, q.z, q.yaw); poseRaven(a, { fly: 0, ph: 0, v: 0, t: 0, look: 0, peck: 0, hop: 0, tilt: 0, caw: 0, splint: false, hurt: false, dead: true, fluff: 0 }); this.common(a, 60); return; }
    const kind = q.k === Kd.Deer ? 'deer' : KIND[q.k], a = this.actor('c' + q.id, kind), Q = QUAD[kind]; if (a.s.set !== 1) { a.s.set = 1; poseQuad(a, Q, { v: 0, ph: 0.1, gz: 0, li: 0, up: 0, cr: 0, dd: 1, al: 0, look: 0.3, lame: 0, t: q.id, gr: [0, 0, 0, 0] }, kind); }
    const cx = Q.J[0][1] * sz, r = RAD[q.k] * 0.33 * sz; a.place(q.x + Math.cos(q.yaw) * cx * 0.5, y + r * lerp(0.75, 1, q.meat / q.full), q.z - Math.sin(q.yaw) * cx * 0.5, q.yaw, 0, Math.PI / 2, sz); const e = 1 - q.meat / q.full; a.tint.set(1 - 0.25 * e, 1 - 0.62 * e, 1 - 0.66 * e, 0); this.common(a, 40); a.fx.x = clamp(this.g.wx.snow * 1.2); void dt;
  }
  private person(p: Game['story']['people']['list'][number], d: number, dt: number) {
    const g = this.g, kind = p.id === 'ida' && !g.story.ida.coat ? 'shirt' : p.id, a = this.actor('p' + p.id, kind), s = a.s; if (s.ph === undefined) { s.ph = p.phase; for (const k of ['stand', 'sit', 'crouch', 'lie', 'lean', 'work', 'dragged']) s[k] = p.pose === k ? 1 : 0; s.v = p.v; s.tk = 0; } s.v = damp(s.v, p.to ? p.v : 0, 7, dt); const sp = s.v; s.ph += sp * dt / lerp(1.05, 1.5, smooth(0.6, 1.6, sp)) + (sp < 0.1 && (p.pose === 'work' || p.pose === 'crouch') ? dt * 0.42 : 0); for (const k of ['stand', 'sit', 'crouch', 'lie', 'lean', 'work', 'dragged']) s[k] = damp(s[k], (sp > 0.15 ? 'stand' : p.pose) === k ? 1 : 0, 3.4, dt);
    const talk = g.story.talk && g.story.talk.who === (p.id as string) && !g.story.ready ? 1 : 0; s.tk = damp(s.tk, talk, 5, dt); const lie = Math.max(s.lie, s.dragged), L = LOOKS[kind]; const roll = lie * 1.35, pitch = s.dragged * 0.2; const y = p.y + lie * 0.13 - (lie > 0.3 ? 0 : Math.min(0.12, g.wx.snow * 0.2)); a.place(p.x + Math.cos(p.yaw) * lie * 0.75 * L.h, y, p.z - Math.sin(p.yaw) * lie * 0.75 * L.h, p.yaw, pitch, roll, L.h);
    const k = { ...s }; if (lie > 0.05) { k.sit = Math.max(k.sit, lie * 0.7); k.crouch = Math.max(k.crouch, lie * 0.35); } posePerson(a, { v: sp, ph: s.ph, t: this.t + p.id.length * 1.3, pose: p.pose, k, look: p.look, lame: p.lame, talk: s.tk, pocket: p.id === 'wick' && !(g.story.has('voss_true') && s.tk > 0.3), hold: p.lamp && lie < 0.3, gr: [0, 0] }); const cold = p.id === 'ida' && g.story.ida.st === 'lost' ? smooth(35.5, 31, g.story.ida.core) : p.id === 'ida' && g.story.ida.st === 'dead' ? 1 : 0; a.tint.set(1 - 0.16 * cold, 1 - 0.04 * cold, 1 + 0.12 * cold, 0); this.common(a, d);
  }
}
void joint;
