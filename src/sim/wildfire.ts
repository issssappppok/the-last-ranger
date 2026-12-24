import { clamp, smooth } from '../core/math';
import { hash2 } from '../core/rng';
import type { Rng } from '../core/rng';
import { FLUME, HALF } from '../world/layout';
import { lakeE } from '../world/terrain';
import type { World } from '../world/world';
import { F_BURNT, F_SPECIAL, Sp } from '../world/trees';
import type { Weather } from './weather';

/** Fire on the ground: 8 m cells, driven by wind, slope, drought and whatever is lying about. */
export const WN = 256, WC = 8;
const RATE = 0.27, SPOT = 0.0006;
export class Wildfire {
  fuel = new Uint8Array(WN * WN); burnt = new Uint8Array(WN * WN); wetted = new Uint8Array(WN * WN); burning = new Map<number, number>(); acc = 0; area = 0; first = -1; cause = ''; onBurn: (i: number, x: number, z: number) => void = () => {}; onStart: (x: number, z: number, cause: string) => void = () => {}; stopped = 0;
  constructor(public w: World, public wx: Weather, public rng: Rng) {
    for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) { const x = -HALF + (i + 0.5) * WC, z = -HALF + (j + 0.5) * WC, b = w.biome, r = w.terrain.riverAt(x, z); let f = 0.25 + 0.75 * b.get('forest', x, z) + 0.45 * b.get('grass', x, z) - 0.75 * b.char(x, z) - 0.9 * b.get('gravel', x, z) - 0.8 * smooth(0.45, 0.95, b.get('wet', x, z)) - 0.35 * b.leafy(x, z); if (lakeE(x, z, w.terrain.noise) < 1.01 || (r && r.d < r.s.w + 3)) f = 0; if (w.terrain.slope(x, z) > 1.2) f *= 0.4; this.fuel[j * WN + i] = clamp(f) * 255; }
  }
  idx(x: number, z: number) { const i = Math.floor((x + HALF) / WC), j = Math.floor((z + HALF) / WC); return i < 1 || j < 1 || i >= WN - 1 || j >= WN - 1 ? -1 : j * WN + i; }
  pos(i: number): [number, number] { return [-HALF + (i % WN + 0.5) * WC, -HALF + (Math.floor(i / WN) + 0.5) * WC]; }
  can(x: number, z: number, t: number) { const i = this.idx(x, z); return i >= 0 && !this.burnt[i] && this.fuel[i] > 50 && !this.wetted[i] && this.wx.g('dry', t) > 0.32 && this.wx.g('rain', t) < 0.2; }
  light(x: number, z: number, t: number, cause: string): boolean { const i = this.idx(x, z); if (i < 0 || this.burnt[i] || this.burning.has(i) || this.fuel[i] < 40) return false; const fresh = this.burning.size === 0; this.burning.set(i, 1.6 + 2 * this.fuel[i] / 255); if (fresh) { this.first = t; this.cause = cause; this.area = 0; this.onStart(x, z, cause); } return true; }
  /** Bare earth: nothing left here to burn. */
  clear(x: number, z: number) { const i = this.idx(x, z); if (i >= 0) this.fuel[i] = 0; }
  /** A burn you light and hold yourself: a strip that is gone before the fire gets there. */
  strip(pts: number[][], w: number, t: number) { void t; for (let k = 0; k < pts.length - 1; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4); for (let q = 0; q <= n; q++) for (let a = -w; a <= w; a += 8) for (let b = -w; b <= w; b += 8) { const i = this.idx(x0 + (x1 - x0) * q / n + a, z0 + (z1 - z0) * q / n + b); if (i >= 0 && !this.burnt[i] && this.fuel[i] > 20) { this.burning.delete(i); this.char(i); } } } }
  /** River water in the old flume. `far` is how much of the way down it gets. */
  flood(far = 1) { for (let k = 0; k < (FLUME.length - 1) * far; k++) { const [x0, z0] = FLUME[k], [x1, z1] = FLUME[k + 1], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4); for (let q = 0; q <= n; q++) for (const o of [-12, -4, 4, 12]) for (const o2 of [-6, 6]) { const i = this.idx(x0 + (x1 - x0) * q / n + o, z0 + (z1 - z0) * q / n + o2); if (i >= 0) { this.wetted[i] = 1; this.burning.delete(i); } } } }
  /** Water thrown on it. */
  quench(i: number) { this.burning.delete(i); this.wetted[i] = 1; this.stopped = this.burning.size ? this.stopped : this.now; }
  soak(x: number, z: number, r: number) { for (let b = -r; b <= r; b += WC) for (let a = -r; a <= r; a += WC) if (a * a + b * b <= r * r) { const i = this.idx(x + a, z + b); if (i >= 0) this.quench(i); } }
  now = 0;
  /** More than a patch that one bolt lit on the ridge and one shower puts out: something people talk about and fight. */
  get big() { return this.burning.size > 0 && (this.cause !== 'strike' || this.area > 60); }
  /** Somebody is standing there with a wet sack: [x, z, radius]. */
  guard: number[][] = [];
  private held(n: number) { if (!this.guard.length) return false; const [x, z] = this.pos(n); return this.guard.some((g) => Math.hypot(g[0] - x, g[1] - z) < g[2]); }
  near(x: number, z: number, r: number): number { let d = r; for (const i of this.burning.keys()) { const p = this.pos(i); d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); } return d; }
  step(dt: number, t: number) {
    this.now = t; if (!this.burning.size) return; this.acc += dt; while (this.acc >= 0.1) { this.acc -= 0.1; this.tick(0.1, t); }
  }
  private tick(dt: number, t: number) {
    const w = this.wx.at(t), dry = smooth(0.12, 0.85, w.dry), humid = 1 - 0.55 * smooth(0, 1, Math.cos(((t % 24) - 4) / 24 * 6.283)), wet = clamp(w.rain / 0.8); const wx = w.dirx, wz = w.dirz; const add: number[] = [];
    for (const [i, left] of [...this.burning]) {
      const l = left - dt * (1 + 7 * wet + (dry < 0.1 ? 2 : 0)); if (l <= 0) { this.burning.delete(i); this.char(i); continue; } this.burning.set(i, l); const h0 = this.w.terrain.height(...this.pos(i));
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const n = i + q * WN + p; if (this.burnt[n] || this.burning.has(n) || this.wetted[n] || this.fuel[n] < 26) continue; const L = Math.hypot(p, q), al = (p * wx + q * wz) / L, dh = this.w.terrain.height(...this.pos(n)) - h0, k = RATE * (this.fuel[n] / 255) * dry * humid * Math.exp(al * (0.2 + 0.17 * w.wind)) * Math.exp(clamp(dh / 9, -0.6, 0.8)) / L * (1 - wet); if (this.rng.next() < 1 - Math.exp(-k * dt)) add.push(n); }
      if (w.wind > 5.5 && this.fuel[i] > 150 && this.rng.next() < SPOT * dry * dt * w.wind) { const d = this.rng.range(2, 3.4), n = i + Math.round(wz * d) * WN + Math.round(wx * d); if (n > 0 && n < WN * WN && this.fuel[n] > 60 && !this.burnt[n] && !this.wetted[n]) add.push(n); }
    }
    for (const n of add) if (!this.held(n) && n % WN > 0 && n % WN < WN - 1 && n >= WN && n < WN * (WN - 1)) this.burning.set(n, 1.2 + 2.6 * this.fuel[n] / 255 * (0.6 + 0.8 * this.rng.next())); if (!this.burning.size) this.stopped = t;
  }
  private char(i: number) {
    this.burnt[i] = 1; this.area++; const [x, z] = this.pos(i), T = this.w.trees; for (let b = -4; b < 4; b += 2) for (let a = -4; a < 4; a += 2) this.w.biome.burn(x + a + 1, z + b + 1, 0.75 + 0.25 * hash2(i + a, b, 1));
    T.near(x, z, 6, (k) => { if (Math.abs(T.x[k] - x) > 4 || Math.abs(T.z[k] - z) > 4 || T.flags[k] & (F_BURNT | F_SPECIAL)) return; const sp = T.sp[k]; if (hash2(k, 5, 9) < (sp === Sp.Beech || sp === Sp.Alder ? 0.35 : sp === Sp.Birch ? 0.6 : sp === Sp.Pine ? 0.68 : 0.93)) T.set(k, F_BURNT); }); this.onBurn(i, x, z);
  }
  save() { const b: number[] = []; for (let i = 0; i < this.burnt.length; i++) if (this.burnt[i]) b.push(i); const w: number[] = []; for (let i = 0; i < this.wetted.length; i++) if (this.wetted[i]) w.push(i); return { b, w, on: [...this.burning], area: this.area, first: this.first, cause: this.cause, stopped: this.stopped }; }
  load(d: any) { this.burnt.fill(0); this.wetted.fill(0); for (const i of d.b) { this.burnt[i] = 1; const [x, z] = this.pos(i); for (let b = -4; b < 4; b += 2) for (let a = -4; a < 4; a += 2) this.w.biome.burn(x + a + 1, z + b + 1, 0.75 + 0.25 * hash2(i + a, b, 1)); } for (const i of d.w) this.wetted[i] = 1; this.burning = new Map(d.on); this.area = d.area; this.first = d.first; this.cause = d.cause; this.stopped = d.stopped; }
}
