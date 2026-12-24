import { clamp, hyp, lerp, smooth, spline } from '../core/math';
import { BOG, CHAR, HALF, PLACES, TRAILS, place } from './layout';
import { Terrain, bogE, lakeE } from './terrain';

export const BN = 1024;             // 2 m texels
export type Ground = 'needles' | 'moss' | 'grass' | 'mud' | 'rock' | 'gravel' | 'leaf' | 'ash' | 'water' | 'wood' | 'snow' | 'ice' | 'stone';

export const inEllipse = (x: number, z: number, c: { x: number; z: number; rx: number; rz: number }) => { const a = (x - c.x) / c.rx, b = (z - c.z) / c.rz; return Math.sqrt(a * a + b * b); };
const MEADOWS = [
  { x: -190, z: 560, rx: 128, rz: 74 }, { x: 402, z: 250, rx: 104, rz: 62 }, { x: -52, z: 142, rx: 44, rz: 34 }, { x: 140, z: 40, rx: 46, rz: 40 },
  { x: -640, z: -405, rx: 40, rz: 34 }, { x: 556, z: -420, rx: 66, rz: 52 }, { x: 330, z: -760, rx: 70, rz: 40 }, { x: 60, z: 760, rx: 90, rz: 40 }, { x: -742, z: 300, rx: 26, rz: 22 },
];

export class Biome {
  /** moss, grass, mud, leaf litter; whatever is left is needle litter. */
  splat = new Uint8Array(BN * BN * 4);
  /** wear, burn, undergrowth, gravel. Changes during play. */
  dyn = new Uint8Array(BN * BN * 4);
  /** evergreen canopy, deciduous canopy */
  canopy = new Uint8Array(BN * BN * 2);
  forest = new Uint8Array(BN * BN);
  wet = new Uint8Array(BN * BN);
  dynVersion = 1;
  constructor(public t: Terrain, lazy = false) { if (!lazy) for (const _ of this.stages()) void _; }
  *stages(): Generator<number> {
    const t = this.t, n = t.noise, S = 2, N2 = BN / S;       // masks at 4 m, then widened
    const F = new Float32Array(N2 * N2), W = new Float32Array(N2 * N2), M = new Float32Array(N2 * N2), C = new Float32Array(N2 * N2), L = new Float32Array(N2 * N2);
    const brook = new Map<number, { x: number; z: number }[]>(); for (const s of t.streams) for (let q = 0; q < s.s.length; q += 5) { const p = s.s[q], seen = new Set<number>(); for (const a of [-16, 0, 16]) for (const b of [-16, 0, 16]) { const k = ((p.z + b + HALF) >> 5) * 64 + ((p.x + a + HALF) >> 5); if (seen.has(k)) continue; seen.add(k); if (!brook.has(k)) brook.set(k, []); brook.get(k)!.push(p); } }
    for (let j = 0; j < N2; j++) for (let i = 0; i < N2; i++) {
      const x = -HALF + (i + 0.5) * 4, z = -HALF + (j + 0.5) * 4, k = j * N2 + i, h = t.height(x, z), sl = t.slope(x, z, 3);
      const wn = n.fbm(x / 60 + 4, z / 60 + 8, 3);
      let meadow = 0; for (const m of MEADOWS) meadow = Math.max(meadow, smooth(1.12, 0.82, inEllipse(x, z, m) + 0.22 * wn));
      meadow = Math.max(meadow, 0.95 * smooth(0.3, 0.46, n.fbm(x / 105 - 40, z / 105 + 17, 3)) * smooth(130, 90, h));
      const e = lakeE(x, z, n), be = bogE(x, z, n), bog = smooth(1.06, 0.86, be);
      const rv = t.riverAt(x, z), rd = rv ? rv.d - rv.s.w : 60;
      let wet = Math.max(bog, smooth(1.16, 1.0, e), smooth(14, 1, rd) * 0.9); for (const q of brook.get(((z + HALF) >> 5) * 64 + ((x + HALF) >> 5)) ?? []) { const d = Math.abs(q.x - x) + Math.abs(q.z - z); if (d < 16) wet = Math.max(wet, 0.7 * (1 - d / 18)); }
      const char = smooth(1.08, 0.86, inEllipse(x, z, CHAR) + 0.3 * n.fbm(x / 74, z / 74 + 60, 3));
      let f = 0.96 * (1 - meadow) * (1 - smooth(0.75, 1.25, sl));
      f *= 1 - 0.94 * bog; f *= smooth(1.0, 1.07, e); f *= smooth(1.2, 6, rd); f *= 1 - 0.62 * char; f *= lerp(1, 0.5, smooth(150, 215, h));
      F[k] = clamp(f); W[k] = clamp(wet + 0.12 * wn); M[k] = meadow; C[k] = char;
      L[k] = smooth(-0.05, 0.3, n.fbm(x / 150 + 55, z / 150 - 20, 2)) * smooth(110, 60, h);
    }
    const bil = (A: Float32Array, x: number, z: number) => { const u = clamp((x + HALF) / 4 - 0.5, 0, N2 - 1.001), v = clamp((z + HALF) / 4 - 0.5, 0, N2 - 1.001), a = Math.floor(u), b = Math.floor(v), q = b * N2 + a, s = u - a, r = v - b; return (A[q] * (1 - s) + A[q + 1] * s) * (1 - r) + (A[q + N2] * (1 - s) + A[q + N2 + 1] * s) * r; };
    this.leafy = (x, z) => bil(L, x, z); this.char = (x, z) => bil(C, x, z); this.meadow = (x, z) => bil(M, x, z);
    yield 0.4; const yards = ['camp', 'landing', 'gate', 'kilns', 'tower'].map(place);
    for (let j = 0; j < BN; j++) for (let i = 0; i < BN; i++) {
      const x = -HALF + (i + 0.5) * 2, z = -HALF + (j + 0.5) * 2, k = j * BN + i, h = t.height(x, z);
      const f = bil(F, x, z), w = bil(W, x, z), m = bil(M, x, z), c = bil(C, x, z), l = bil(L, x, z);
      const n1 = n.n2(x / 13 + 3, z / 13) * 0.6 + n.n2(x / 5, z / 5 + 9) * 0.4, n2 = n.n2(x / 21 - 30, z / 21);
      const e = lakeE(x, z, n), be = hyp((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz), rv = t.riverAt(x, z);
      const nave = f * smooth(260, 120, hyp(x + 300, z + 190)), moss = clamp(smooth(-0.1, 0.55, n1 + 0.75 * w + 0.36 * f + 0.55 * nave - 0.28) * (1 - c * 0.7));
      const grass = clamp(Math.max(m, c * 0.55, smooth(0.62, 0.2, f)) * (0.8 + 0.5 * n1) * (1 - smooth(1.02, 0.97, e)));
      const mud = clamp(smooth(0.55, 1, w + 0.25 * n2) * (be < 1.1 ? 0.9 : 0.55));
      const leaf = clamp(l * f * (0.7 + 0.6 * n2));
      this.splat[k * 4] = moss * 255; this.splat[k * 4 + 1] = grass * 255; this.splat[k * 4 + 2] = mud * 255; this.splat[k * 4 + 3] = leaf * 255;
      let gravel = Math.max(smooth(1.05, 0.985, e + 0.03 * n1) * (h > -2.6 ? 1 : 0.5), rv ? smooth(rv.s.w + 4, rv.s.w - 1, rv.d + 1.2 * n1) : 0);
      for (const p of yards) { const id = p.id; if (Math.abs(x - p.x) > p.pad! + 12 || Math.abs(z - p.z) > p.pad! + 12) continue; gravel = Math.max(gravel, (id === 'landing' || id === 'gate' ? 0.55 : 0.36) * smooth(p.pad! * 1.05, p.pad! * 0.4, hyp(x - p.x, z - p.z) + 4 * n1)); }
      this.dyn[k * 4 + 1] = c * (0.42 + 0.3 * n2) * 255 * smooth(0.02, 0.2, c);
      this.dyn[k * 4 + 2] = clamp((0.35 + 0.65 * smooth(-0.5, 0.4, n1 + n2)) * smooth(1.5, 0.7, t.slope(x, z)) * (1 - gravel * 0.9) * smooth(1.0, 1.03, e)) * 255;
      this.dyn[k * 4 + 3] = gravel * 255; this.forest[k] = f * 255; this.wet[k] = w * 255;
    }
    for (const tr of TRAILS) this.stampTrail(tr.pts, tr.w, tr.wear);
    for (const p of PLACES) if (p.pad && p.id !== 'island' && p.id !== 'queen' && p.id !== 'den') this.stamp(p.x, p.z, p.pad * 0.8, p.id === 'cabin' ? 0.62 : 0.5);
    for (const [id, r] of [['cabin', 5], ['nave', 2.6], ['fordshelter', 4], ['tower', 3.5], ['boathouse', 3]] as const) { const p = place(id); for (let z = -r; z <= r; z += 1) for (let x = -r; x <= r; x += 1) if (x * x + z * z < r * r) this.dyn[this.idx(p.x + x, p.z + z) * 4 + 2] = 0; }
  }
  leafy: (x: number, z: number) => number; char: (x: number, z: number) => number; meadow: (x: number, z: number) => number;
  private stampTrail(pts: number[][], w: number, wear: number) { for (const p of spline(pts, 1)) this.stamp(p[0], p[1], w + 0.7, wear); }
  /** Raise wear in a small disc; used by authored trails and by feet. */
  stamp(x: number, z: number, r: number, v: number) {
    const i0 = Math.floor((x - r + HALF) / 2 - 0.5), i1 = Math.ceil((x + r + HALF) / 2), j0 = Math.floor((z - r + HALF) / 2 - 0.5), j1 = Math.ceil((z + r + HALF) / 2);
    for (let j = Math.max(0, j0); j <= Math.min(BN - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(BN - 1, i1); i++) {
      const d = hyp(-HALF + (i + 0.5) * 2 - x, -HALF + (j + 0.5) * 2 - z), a = clamp((r + 0.9 - d) / 1.8), k = (j * BN + i) * 4;
      if (a > 0) this.dyn[k] = Math.max(this.dyn[k], v * a * 255);
    }
  }
  /** Feet slowly make paths. The map holds whole numbers only: what is too little for one is carried on to the next step. */
  carry = 0;
  tread(x: number, z: number, amt: number) {
    const k = this.idx(x, z) * 4, v = this.dyn[k]; if (v >= 165) return; if (amt < 4) { this.carry += amt; amt = Math.floor(this.carry); this.carry -= amt; if (!amt) return; }
    const n = Math.min(165, Math.floor(v + amt)); this.dyn[k] = n; this.dirty(x, z); if (n > 58 && Math.floor(n / 11) !== Math.floor(v / 11)) this.regrow(k >> 2);
  }
  burn(x: number, z: number, v: number) { const q = this.idx(x, z), k = q * 4, g = Math.max(this.dyn[k + 1], Math.floor(v * 255)), u = Math.min(this.dyn[k + 2], 40); if (g === this.dyn[k + 1] && u === this.dyn[k + 2]) return; this.dyn[k + 1] = g; this.dyn[k + 2] = u; this.dirty(x, z); this.regrow(q); }
  /** Blocks of 8 m where plants have to be drawn anew because the ground changed; null means everywhere. */
  redo: Set<number> | null = null;
  private regrow(q: number) { this.redo?.add((Math.floor(q / BN) >> 2) * (BN >> 2) + ((q % BN) >> 2)); }
  dirtyRows: [number, number] | null = null;
  dirty(_x: number, z: number) { const j = clamp(Math.floor((z + HALF) / 2), 0, BN - 1); if (!this.dirtyRows) this.dirtyRows = [j, j]; else { if (j < this.dirtyRows[0]) this.dirtyRows[0] = j; if (j > this.dirtyRows[1]) this.dirtyRows[1] = j; } this.dynVersion++; }
  idx(x: number, z: number) { return clamp(Math.floor((z + HALF) / 2), 0, BN - 1) * BN + clamp(Math.floor((x + HALF) / 2), 0, BN - 1); }
  get(m: 'moss' | 'grass' | 'mud' | 'leaf' | 'wear' | 'burn' | 'under' | 'gravel' | 'forest' | 'wet', x: number, z: number): number {
    const k = this.idx(x, z);
    switch (m) {
      case 'moss': return this.splat[k * 4] / 255; case 'grass': return this.splat[k * 4 + 1] / 255; case 'mud': return this.splat[k * 4 + 2] / 255; case 'leaf': return this.splat[k * 4 + 3] / 255;
      case 'wear': return this.dyn[k * 4] / 255; case 'burn': return this.dyn[k * 4 + 1] / 255; case 'under': return this.dyn[k * 4 + 2] / 255; case 'gravel': return this.dyn[k * 4 + 3] / 255;
      case 'forest': return this.forest[k] / 255; default: return this.wet[k] / 255;
    }
  }
  /** Rows of the cover that changed: a tree came down, a wood burned. */
  canRows: [number, number] | null = null;
  canDirty(a: number, b: number) { this.canRows = this.canRows ? [Math.min(a, this.canRows[0]), Math.max(b, this.canRows[1])] : [a, b]; }
  /** Canopy closure 0..1; `leaf` is how much foliage broadleaves carry. */
  cover(x: number, z: number, leaf: number): number { const k = this.idx(x, z) * 2; return clamp(this.canopy[k] / 255 + this.canopy[k + 1] / 255 * (0.18 + 0.82 * leaf)); }
  /** What is underfoot when there is no snow. */
  ground(x: number, z: number): Ground {
    const k = this.idx(x, z) * 4, s = this.splat, d = this.dyn;
    if (this.t.slope(x, z) > 0.95) return 'rock';
    if (d[k + 3] > 130) return 'gravel';
    if (d[k + 1] > 90) return 'ash';
    if (s[k + 2] > 140) return 'mud';
    if (d[k] > 120) return 'mud';
    if (s[k + 1] > 120) return 'grass';
    if (s[k + 3] > 110) return 'leaf';
    if (s[k] > 135) return 'moss';
    return 'needles';
  }
}
