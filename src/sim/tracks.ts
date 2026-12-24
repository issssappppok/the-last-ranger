import { clamp, dirName, smooth } from '../core/math';
import { hash2 } from '../core/rng';
import { HALF } from '../world/layout';
import type { World } from '../world/world';
import type { Weather } from './weather';

/** Footprints are not stored one by one. Every walker leaves a line of nodes; prints are worked out from them when somebody looks. */
export const enum Foot { Deer, Wolf, Bear, Fox, Hare, Raven, Boot, BootDrag, BootSmall, BootOld, Dog, Tyre }
export interface FootDef { name: string; stride: number; gap: number; size: number; long: number; }
export const FEET: FootDef[] = [
  { name: 'deer', stride: 0.72, gap: 0.12, size: 0.075, long: 0.09 }, { name: 'wolf', stride: 0.68, gap: 0.05, size: 0.1, long: 0.12 }, { name: 'bear', stride: 0.62, gap: 0.2, size: 0.17, long: 0.26 }, { name: 'fox', stride: 0.36, gap: 0.03, size: 0.05, long: 0.06 }, { name: 'hare', stride: 0.42, gap: 0.06, size: 0.05, long: 0.11 }, { name: 'raven', stride: 0.22, gap: 0.05, size: 0.05, long: 0.09 },
  { name: 'boots', stride: 0.74, gap: 0.12, size: 0.11, long: 0.3 }, { name: 'boots, one foot dragging', stride: 0.62, gap: 0.12, size: 0.115, long: 0.31 }, { name: 'small boots', stride: 0.6, gap: 0.09, size: 0.095, long: 0.26 }, { name: 'boots, nailed', stride: 0.8, gap: 0.12, size: 0.11, long: 0.3 }, { name: 'dog', stride: 0.6, gap: 0.11, size: 0.085, long: 0.095 }, { name: 'tyre', stride: 0.4, gap: 0.78, size: 0.2, long: 0.42 },
];
export type MarkKind = 'scat' | 'blood' | 'fur' | 'twig' | 'bed' | 'rub' | 'drag' | 'butt' | 'cloth' | 'match' | 'feathers' | 'snareset';
export interface Mark { k: MarkKind; x: number; z: number; t: number; f: Foot; yaw: number; note?: string; id?: string; }
export interface Print { x: number; z: number; yaw: number; s: number; f: Foot; t: number; who: number; left: boolean; run: boolean; snow: boolean; }
const N = 52000;
// how well each ground takes a print, and how many mm of rain it takes to blur it to a third
const TAKE: Record<string, [number, number]> = { mud: [1, 9], ash: [0.95, 4], moss: [0.5, 11], grass: [0.4, 10], leaf: [0.36, 9], needles: [0.42, 9], gravel: [0.26, 8], rock: [0.03, 1], water: [0, 1], stone: [0.02, 1], wood: [0.05, 1], ice: [0.05, 1], snow: [1, 3] };
const CODES = Object.keys(TAKE);

export class Tracks {
  x = new Float32Array(N); z = new Float32Array(N); t = new Float32Array(N); len = new Float32Array(N); who = new Int32Array(N); foot = new Uint8Array(N); prev = new Int32Array(N).fill(-1); gen = new Int32Array(N); gr = new Uint8Array(N); run = new Uint8Array(N); head = 0; total = 0; last = new Map<number, number>(); marks: Mark[] = []; private cells = new Map<number, number[]>();
  constructor(public w: World, public wx: Weather) {}
  private cell(x: number, z: number) { return Math.floor((z + HALF) / 16) * 128 + Math.floor((x + HALF) / 16); }
  /** Called as something walks. `min` is the spacing that is worth remembering. */
  step(who: number, f: Foot, x: number, z: number, t: number, run = false, min = 3) {
    const l = this.last.get(who); if (l !== undefined && this.who[l] === who) { const d = Math.hypot(this.x[l] - x, this.z[l] - z); if (d < min) return; if (d > 60 || t - this.t[l] > 1.5) { this.put(who, f, x, z, t, run, -1); return; } this.put(who, f, x, z, t, run, l); } else this.put(who, f, x, z, t, run, -1);
  }
  private put(who: number, f: Foot, x: number, z: number, t: number, run: boolean, prev: number) {
    const i = this.head; if (this.total >= N) { const c = this.cells.get(this.cell(this.x[i], this.z[i])); if (c) { const k = c.indexOf(i); if (k >= 0) c.splice(k, 1); } } this.x[i] = x; this.z[i] = z; this.t[i] = t; this.who[i] = who; this.foot[i] = f; this.run[i] = run ? 1 : 0; this.prev[i] = prev; this.gen[i] = this.total; this.len[i] = prev >= 0 ? this.len[prev] + Math.hypot(this.x[prev] - x, this.z[prev] - z) : 0;
    this.gr[i] = CODES.indexOf(this.wx.g('snow', t) > 0.02 ? 'snow' : this.w.biome.ground(x, z)); const c = this.cell(x, z), a = this.cells.get(c); a ? a.push(i) : this.cells.set(c, [i]); this.last.set(who, i); this.head = (this.head + 1) % N; this.total++;
  }
  mark(m: Mark) { this.marks.push(m); if (this.marks.length > 900) this.marks.splice(0, 60); }
  /** 0 gone .. 1 fresh and sharp. */
  strength(code: number, x: number, z: number, t0: number, t: number): number {
    const g = CODES[code], [b, k] = TAKE[g]; if (b < 0.02) return 0; const f = this.wx.fell(t0, t), can = this.w.biome.cover(x, z, this.wx.g('leaf', t)); const patch = 0.72 + 0.56 * hash2(Math.floor(x / 1.7), Math.floor(z / 1.7), 5);
    if (g === 'snow') { if (this.wx.g('snow', t) < 0.012) return 0; return clamp(b * Math.exp(-f.snow * (1 - 0.45 * can) / 0.035 - f.rain / k - f.heat / 420 - (t - t0) / 160)) * Math.min(1, patch + 0.2); }
    if (this.wx.g('snow', t) > 0.03) return 0; const wet = clamp(0.55 + 0.6 * this.wx.g('wet', t0)); return clamp(b * wet * Math.exp(-f.rain * (1 - 0.6 * can) / (k * 1.6) - (t - t0) / 90) * patch * 1.25);
  }
  near(x: number, z: number, r: number, t: number, out: Print[], max = 900): Print[] {
    out.length = 0; for (let j = Math.floor((z - r - 8 + HALF) / 16); j <= Math.floor((z + r + 8 + HALF) / 16); j++) for (let i = Math.floor((x - r - 8 + HALF) / 16); i <= Math.floor((x + r + 8 + HALF) / 16); i++) { const c = this.cells.get(j * 128 + i); if (!c) continue; for (let q = c.length - 1; q >= 0; q--) {
      const a = c[q], p = this.prev[a]; if (p < 0 || this.who[p] !== this.who[a] || this.gen[p] > this.gen[a] || this.gen[a] - this.gen[p] >= N || Math.abs(this.len[a] - this.len[p]) > 70) continue; const s0 = this.strength(this.gr[a], this.x[a], this.z[a], this.t[a], t); if (s0 < 0.05) continue;
      const F = FEET[this.foot[a]], run = this.run[a] > 0, st = F.stride * (run ? 1.9 : 1), x0 = this.x[p], z0 = this.z[p], dx = this.x[a] - x0, dz = this.z[a] - z0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, l0 = this.len[p]; const yaw = Math.atan2(-ux, -uz); const w = this.who[a];
      for (let k = Math.ceil(l0 / st); k * st < l0 + L; k++) { const d = k * st - l0, left = (k & 1) === 0, wob = 0.22 * Math.sin(k * st * 0.35 + w), side = (left ? -1 : 1) * F.gap + wob, px = x0 + ux * d - uz * side, pz = z0 + uz * d + ux * side; if ((px - x) ** 2 + (pz - z) ** 2 > r * r) continue; const s = s0 * (0.6 + 0.55 * hash2(k, w, 3)); if (s < 0.09) continue; out.push({ x: px, z: pz, yaw: yaw + (hash2(k, w, 1) - 0.5) * 0.24, s: Math.min(1, s), f: this.foot[a], t: this.t[p] + (this.t[a] - this.t[p]) * d / L, who: w, left, run, snow: CODES[this.gr[a]] === 'snow' }); if (out.length >= max) return out; }
    } } return out;
  }
  markStrength(m: Mark, t: number) { const f = this.wx.fell(m.t, t), can = this.w.biome.cover(m.x, m.z, this.wx.g('leaf', t)), sn = f.snow * (1 - 0.4 * can); const rain = f.rain * (1 - 0.6 * can), age = t - m.t; const k = m.k === 'blood' ? Math.exp(-rain / 7 - age / 60) : m.k === 'scat' ? Math.exp(-rain / 90 - age / 150) : m.k === 'fur' || m.k === 'feathers' ? Math.exp(-rain / 60 - age / 130) : m.k === 'twig' || m.k === 'rub' ? Math.exp(-age / 400) : m.k === 'bed' ? Math.exp(-age / 30 - rain / 20) : Math.exp(-age / 300); return clamp(k * (m.k === 'twig' || m.k === 'rub' || m.k === 'cloth' ? 1 : Math.exp(-sn / 0.03))); }
  marksNear(x: number, z: number, r: number, t: number, fn: (m: Mark, s: number) => void) { for (const m of this.marks) if (Math.abs(m.x - x) < r && Math.abs(m.z - z) < r) { const s = this.markStrength(m, t); if (s > 0.12) fn(m, s); } }
  /** What a careful look tells you. `skill` 0..1 sharpens the answer. */
  read(p: Print, t: number, skill: number): string {
    const F = FEET[p.f], age = t - p.t, f = this.wx.fell(p.t, t); const old = f.snow > 0.004 ? 'New snow has settled in it' : f.rain > 1.2 && !p.snow ? 'Rain has been in it' : age < 0.7 ? 'The edges are still falling in' : age < 4 ? 'Edges sharp' : age < 14 ? (p.snow ? 'Frozen hard at the rim' : 'Dried at the rim') : 'Old, slumped at the rim'; const when = skill < 0.3 ? '' : age < 0.7 ? ' Minutes, not hours.' : age < 3 ? ' An hour or two.' : age < 9 ? ' This side of half a day.' : age < 26 ? ' Yesterday, I would say.' : ' Days.'; const way = dirName(0, 0, -Math.sin(p.yaw), -Math.cos(p.yaw));
    const what = p.f === Foot.Deer ? 'Deer. Two clean slots' : p.f === Foot.Wolf ? 'Wolf. Bigger than my palm, one line, no wandering' : p.f === Foot.Bear ? 'Bear. Heel, five toes, claws well forward' : p.f === Foot.Fox ? 'Fox, neat as stitching' : p.f === Foot.Hare ? 'Hare. Long feet landing ahead of the short' : p.f === Foot.Raven ? 'Raven, walking like a landlord' : p.f === Foot.Dog ? 'Dog, or something like one. It wanders, and the toes are splayed' : p.f === Foot.Tyre ? 'Tyres' : p.f === Foot.BootDrag ? 'Boots, a big pair. The left one leaves a scrape before every print' : p.f === Foot.BootSmall ? 'Boots. Small, light, new tread' : p.f === Foot.BootOld ? 'Boots with nails in them. Somebody in a hurry' : 'My own boots';
    return `${what}. Heading ${({ N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' } as Record<string, string>)[way]}${p.run ? ', running' : ''}. ${old}.${when}`;
  }
  save() { const n = Math.min(this.total, N), o: number[][] = [], keep = Math.min(n, 9000); for (let q = n - keep; q < n; q++) { const i = (this.head - n + q + N * 2) % N; o.push([Math.round(this.x[i] * 10), Math.round(this.z[i] * 10), Math.round(this.t[i] * 100), this.who[i], this.foot[i], this.run[i], this.gr[i], this.prev[i] >= 0 && this.gen[i] - this.gen[this.prev[i]] <= q - n + keep ? this.gen[i] - this.gen[this.prev[i]] : 0]); } return { n: o, m: this.marks }; }
  load(d: any) { this.cells.clear(); this.last.clear(); this.head = 0; this.total = 0; this.prev.fill(-1); this.who.fill(0); for (const q of d.n) { const i = this.head, back = q[7], pi = back && back <= this.total ? i - back : -1; this.put(q[3], q[4], q[0] / 10, q[1] / 10, q[2] / 100, !!q[5], pi >= 0 && this.who[pi] === q[3] ? pi : -1); this.gr[i] = q[6]; } this.marks = d.m; }
}
export { smooth };
