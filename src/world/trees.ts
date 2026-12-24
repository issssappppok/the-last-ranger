import { clamp, lerp, segDist, smooth, spline } from '../core/math';
import { hash2 } from '../core/rng';
import { BOG, FLUME, HALF, ISLAND, PLACES, TRAILS, place } from './layout';
import { Biome, BN, inEllipse } from './biome';
import { Terrain, bogE, lakeE } from './terrain';

export const enum Sp { Spruce, Pine, Birch, Beech, Alder, Snag, Burnt, Young, BogPine }
export const SPECIES = [
  { id: 'spruce', name: 'spruce', h: 27, r: 0.34, crown: 3.1, ever: 1, wood: 9 },
  { id: 'pine', name: 'pine', h: 23, r: 0.32, crown: 3.3, ever: 1, wood: 8 },
  { id: 'birch', name: 'birch', h: 16, r: 0.16, crown: 2.7, ever: 0, wood: 4 },
  { id: 'beech', name: 'beech', h: 23, r: 0.5, crown: 5.2, ever: 0, wood: 12 },
  { id: 'alder', name: 'alder', h: 9.5, r: 0.14, crown: 2.4, ever: 0, wood: 3 },
  { id: 'snag', name: 'dead tree', h: 14, r: 0.27, crown: 0, ever: 1, wood: 6 },
  { id: 'burnt', name: 'burnt tree', h: 12, r: 0.22, crown: 0, ever: 1, wood: 4 },
  { id: 'young', name: 'young spruce', h: 5, r: 0.07, crown: 1.2, ever: 1, wood: 1 },
  { id: 'bogpine', name: 'bog pine', h: 5.5, r: 0.1, crown: 1.3, ever: 1, wood: 1 },
] as const;
export const NSP = SPECIES.length;
export const F_FELLED = 1, F_BURNT = 2, F_SPECIAL = 4, F_BARKED = 8;
export const CELL = 32, CN = 64;

export class Trees {
  n = 0; x: Float32Array; y: Float32Array; z: Float32Array; s: Float32Array; rot: Float32Array; sp: Uint8Array; flags: Uint8Array;
  cellStart: Int32Array; items: Int32Array;
  /** Boulders: x, y, z, radius, rot, squash; logs: ax, ay, az, bx, by, bz, r */
  rocks: Float32Array; nRocks = 0; logs: Float32Array; nLogs = 0; stumps: { x: number; y: number; z: number; r: number; fresh: boolean; /** the way it fell */ a?: number }[] = [];
  rockCell: Map<number, number[]> = new Map(); logCell: Map<number, number[]> = new Map();
  special: Record<string, number> = {};
  version = 1;
  constructor(public t: Terrain, public b: Biome, seed: number) {
    const cap = 90000; this.x = new Float32Array(cap); this.y = new Float32Array(cap); this.z = new Float32Array(cap); this.s = new Float32Array(cap); this.rot = new Float32Array(cap); this.sp = new Uint8Array(cap); this.flags = new Uint8Array(cap);
    const noTree = this.blockMap();
    const add = (x: number, z: number, sp: Sp, s: number, fl = 0) => { const i = this.n++; this.x[i] = x; this.z[i] = z; this.y[i] = t.height(x, z) - 0.12; this.s[i] = s; this.sp[i] = sp; this.rot[i] = hash2(i, 77, seed) * 6.283; this.flags[i] = fl; return i; };
    const q = place('queen'), cp = place('cachepine');
    this.special.queen = add(q.x, q.z, Sp.Spruce, 1.72, F_SPECIAL); this.special.cachepine = add(cp.x, cp.z, Sp.Pine, 1.25, F_SPECIAL);
    for (const [x, z, s] of [[ISLAND.x + 13, ISLAND.z - 9, 1.0], [ISLAND.x - 15, ISLAND.z + 6, 0.85], [ISLAND.x + 8, ISLAND.z + 14, 0.7], [ISLAND.x - 9, ISLAND.z - 14, 0.9]]) add(x, z, s > 0.8 ? Sp.Pine : Sp.Birch, s, F_SPECIAL);
    const G = 4.9, NG = Math.floor(HALF * 2 / G), n = t.noise;
    for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
      const x = -HALF + (i + 0.5 + (hash2(i, j, seed) - 0.5) * 0.78) * G, z = -HALF + (j + 0.5 + (hash2(i, j, seed + 1) - 0.5) * 0.78) * G;
      const bi = b.idx(x, z); if (noTree[bi]) continue;
      const f = b.forest[bi] / 255, w = b.wet[bi] / 255, u = hash2(i, j, seed + 2), v = hash2(i, j, seed + 3), g = hash2(i, j, seed + 4), h = t.height(x, z);
      if (h < 0.45 && Math.abs(x - 330) < 420 && Math.abs(z - 560) < 330) continue;
      const nave = smooth(1.1, 0.7, Math.hypot((x + 330) / 250, (z + 150) / 215) + 0.2 * n.fbm(x / 60, z / 60, 2)), char = b.char(x, z), bog = smooth(1.0, 0.85, bogE(x, z, n));
      let sp: Sp, s = lerp(0.72, 1.28, g * 0.6 + v * 0.4);
      if (bog > 0.4) { if (u > 0.055) continue; sp = v < 0.68 ? Sp.BogPine : Sp.Snag; s *= sp === Sp.Snag ? 0.42 : 0.9; }
      else if (char > 0.45) {
        if (u < 0.2) { sp = Sp.Burnt; s *= 1.05; } else if (u < 0.4) { sp = Sp.Birch; s *= 0.42; } else if (u < 0.46) { sp = Sp.Young; s *= 0.8; } else continue;
      } else {
        const dens = f * lerp(0.56, 0.3, nave);
        if (u > dens) { if (u < dens + 0.09 * f && v < 0.55) { sp = Sp.Young; s *= lerp(0.5, 1.15, g); } else continue; }
        else if (w > 0.42 && h < 75) { sp = v < 0.55 ? Sp.Alder : v < 0.8 ? Sp.Birch : Sp.Spruce; }
        else if (nave > 0.35) { sp = v < 0.74 ? Sp.Spruce : v < 0.92 ? Sp.Beech : v < 0.96 ? Sp.Snag : Sp.Young; s *= sp === Sp.Spruce ? 1.34 : 1.1; }
        else if (h > 128) { sp = v < 0.52 ? Sp.Pine : v < 0.9 ? Sp.Spruce : Sp.Snag; s *= lerp(0.92, 0.6, smooth(130, 215, h)); }
        else {
          const l = b.leafy(x, z), dry = n.fbm(x / 120 + 300, z / 120, 2);
          if (v < 0.035) sp = Sp.Snag; else if (v < 0.035 + l * 0.42) sp = g < 0.6 ? Sp.Beech : Sp.Birch; else if (v < 0.12 + l * 0.42) sp = Sp.Birch; else sp = dry > 0.06 ? (g < 0.75 ? Sp.Pine : Sp.Spruce) : (g < 0.86 ? Sp.Spruce : Sp.Pine);
        }
      }
      if (this.n >= cap) break;
      add(x, z, sp, s);
    }
    this.index(); this.canopyMap(); this.scatter(seed, noTree);
  }

  /** Where nothing woody may stand: paths, buildings, water. */
  private blockMap(): Uint8Array {
    const m = new Uint8Array(BN * BN), t = this.t;
    const disc = (x: number, z: number, r: number) => { for (let j = Math.floor((z - r + HALF) / 2); j <= (z + r + HALF) / 2; j++) for (let i = Math.floor((x - r + HALF) / 2); i <= (x + r + HALF) / 2; i++) if (i >= 0 && j >= 0 && i < BN && j < BN && Math.hypot(-HALF + i * 2 + 1 - x, -HALF + j * 2 + 1 - z) <= r) m[j * BN + i] = 1; };
    for (const tr of TRAILS) for (const p of spline(tr.pts, 1.5)) disc(p[0], p[1], tr.w + 1.1);
    for (const p of PLACES) if (p.pad) disc(p.x, p.z, p.pad + (p.id === 'queen' ? 1 : 3));
    for (const s of t.streams) for (const p of s.s) disc(p.x, p.z, p.w + 0.9);
    for (const rv of [t.river, t.outlet]) for (const p of rv) disc(p.x, p.z, p.w + 1.6);
    for (const p of spline(FLUME, 1.5)) disc(p[0], p[1], 1.7);
    disc(place('cachepine').x, place('cachepine').z, 5); disc(place('saltlog').x, place('saltlog').z, 6); disc(place('burrow').x, place('burrow').z, 4.4); disc(place('burrow').x - 6, place('burrow').z, 2.4); disc(place('burrow').x - 11, place('burrow').z, 2); disc(place('burnorigin').x, place('burnorigin').z, 9); disc(ISLAND.x, ISLAND.z, 34);
    return m;
  }
  private index() {
    const c = new Int32Array(CN * CN + 1), id = (i: number) => clamp(Math.floor((this.z[i] + HALF) / CELL), 0, CN - 1) * CN + clamp(Math.floor((this.x[i] + HALF) / CELL), 0, CN - 1);
    for (let i = 0; i < this.n; i++) c[id(i) + 1]++;
    for (let i = 0; i < CN * CN; i++) c[i + 1] += c[i];
    const pos = c.slice(), it = new Int32Array(this.n); for (let i = 0; i < this.n; i++) it[pos[id(i)]++] = i;
    this.cellStart = c; this.items = it;
  }
  canopyMap() { this.b.canopy.fill(0); for (let i = 0; i < this.n; i++) this.shade(i, 0, 0, BN - 1, BN - 1); this.b.canDirty(0, BN - 1); }
  /** The same for the few cells round one tree that has just come down or burned. */
  private light(i: number) {
    const r = SPECIES[this.sp[i]].crown * this.s[i] * 1.12, c = (v: number) => clamp(Math.floor((v + HALF) / 2), 0, BN - 1), k0 = c(this.x[i] - r), k1 = c(this.x[i] + r), j0 = c(this.z[i] - r), j1 = c(this.z[i] + r), A = this.b.canopy, L: number[] = [];
    for (let j = j0; j <= j1; j++) A.fill(0, (j * BN + k0) * 2, (j * BN + k1 + 1) * 2); this.near(this.x[i], this.z[i], r * 1.5 + 14, (q) => L.push(q)); L.sort((a, b) => a - b); for (const q of L) this.shade(q, k0, j0, k1, j1); this.b.canDirty(j0, j1);
  }
  /** What one tree adds to the cover, inside a window of the map. */
  private shade(i: number, k0: number, j0: number, k1: number, j1: number) {
    {
      const A = this.b.canopy; if (this.flags[i] & (F_FELLED | F_BURNT)) return; const S = SPECIES[this.sp[i]]; if (!S.crown) return;
      const r = S.crown * this.s[i] * 1.12, x = this.x[i], z = this.z[i], ch = S.ever ? 0 : 1, a0 = 95;
      for (let j = Math.floor((z - r + HALF) / 2); j <= (z + r + HALF) / 2; j++) for (let k = Math.floor((x - r + HALF) / 2); k <= (x + r + HALF) / 2; k++) {
        if (k < k0 || j < j0 || k > k1 || j > j1) continue; const d = Math.hypot(-HALF + k * 2 + 1 - x, -HALF + j * 2 + 1 - z) / (r + 1); if (d >= 1) continue;
        const q = (j * BN + k) * 2 + ch; A[q] = Math.min(255, A[q] + a0 * (1 - d * d) * (S.ever ? 1.35 : 1.5));
      }
    }
  }
  private scatter(seed: number, no: Uint8Array) {
    const R: number[] = [], L: number[] = [], t = this.t, b = this.b, G = 11, NG = Math.floor(HALF * 2 / G);
    for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
      const x = -HALF + (i + hash2(i, j, seed + 11)) * G, z = -HALF + (j + hash2(i, j, seed + 12)) * G, bi = b.idx(x, z), u = hash2(i, j, seed + 13), v = hash2(i, j, seed + 14);
      const sl = t.slope(x, z, 2), f = b.forest[bi] / 255, h = t.height(x, z), rv = t.riverAt(x, z), nearR = rv ? smooth(rv.s.w + 9, rv.s.w - 1, rv.d) * (rv.s.w > 11 ? 0.35 : 1) : 0;
      if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < 36 || bogE(x, z, t.noise) < 0.95) continue;
      if (lakeE(x, z, t.noise) < 0.93) continue;
      if (!no[bi] || nearR > 0.2) if (u < 0.05 + 0.3 * smooth(0.35, 0.9, sl) + 0.42 * nearR + (h > 150 ? 0.12 : 0)) {
        const r = (0.35 + 1.75 * v * v * (0.5 + smooth(0.3, 0.9, sl))) * (nearR > 0.3 ? 0.8 : 1); R.push(x, h - r * 0.32, z, r, u * 90, 0.62 + 0.3 * hash2(i, j, seed + 15)); continue;
      }
      if (no[bi]) continue;
      const nave = Math.hypot((x + 330) / 270, (z + 150) / 230) < 1 ? 2.1 : 1;
      if (f > 0.4 && v < 0.05 * nave) {
        const a = u * 40, len = 5 + 9 * hash2(i, j, seed + 16), r = 0.16 + 0.24 * hash2(i, j, seed + 17), bx = x + Math.cos(a) * len, bz = z + Math.sin(a) * len;
        if (no[b.idx(bx, bz)] || no[b.idx((x + bx) / 2, (z + bz) / 2)]) continue; const ya = h + r * 0.7, yb = t.height(bx, bz) + r * 0.7; if (Math.abs(ya - yb) > len * 0.5) continue;
        L.push(x, ya, z, bx, yb, bz, r);
      }
    }
    // the salt log and the deck at Camp No. 4 are placed by hand
    const s = place('saltlog'); this.special.saltlog = L.length / 7; L.push(s.x - 2.4, t.height(s.x - 2.4, s.z) + 0.3, s.z, s.x + 2.4, t.height(s.x + 2.4, s.z + 0.5) + 0.3, s.z + 0.5, 0.36);
    this.rocks = Float32Array.from(R); this.nRocks = R.length / 6; this.logs = Float32Array.from(L); this.nLogs = L.length / 7;
    for (let i = 0; i < this.nRocks; i++) this.put(this.rockCell, R[i * 6], R[i * 6 + 2], i);
    for (let i = 0; i < this.nLogs; i++) { this.put(this.logCell, L[i * 7], L[i * 7 + 2], i); this.put(this.logCell, L[i * 7 + 3], L[i * 7 + 5], i); this.put(this.logCell, (L[i * 7] + L[i * 7 + 3]) / 2, (L[i * 7 + 2] + L[i * 7 + 5]) / 2, i); }
    const c = place('camp'); for (let i = 0; i < 46; i++) { const a = hash2(i, 3, seed) * 6.28, d = 40 + 42 * hash2(i, 4, seed), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (!no[b.idx(x, z)]) this.stumps.push({ x, y: t.height(x, z), z, r: 0.25 + 0.2 * hash2(i, 5, seed), fresh: false }); }
  }
  private put(m: Map<number, number[]>, x: number, z: number, i: number) { const k = Math.floor((z + HALF) / 16) * 128 + Math.floor((x + HALF) / 16), a = m.get(k); if (!a) m.set(k, [i]); else if (a[a.length - 1] !== i) a.push(i); }
  /** Calls f for every standing or felled tree within r. */
  near(x: number, z: number, r: number, f: (i: number, d2: number) => void) {
    const i0 = clamp(Math.floor((x - r + HALF) / CELL), 0, CN - 1), i1 = clamp(Math.floor((x + r + HALF) / CELL), 0, CN - 1), j0 = clamp(Math.floor((z - r + HALF) / CELL), 0, CN - 1), j1 = clamp(Math.floor((z + r + HALF) / CELL), 0, CN - 1), r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * CN + i; for (let k = this.cellStart[c]; k < this.cellStart[c + 1]; k++) { const q = this.items[k], dx = this.x[q] - x, dz = this.z[q] - z, d = dx * dx + dz * dz; if (d <= r2) f(q, d); } }
  }
  nearRocks(x: number, z: number, r: number, f: (i: number) => void) { this.scan(this.rockCell, x, z, r, f); }
  nearLogs(x: number, z: number, r: number, f: (i: number) => void) { this.scan(this.logCell, x, z, r, f); }
  private scan(m: Map<number, number[]>, x: number, z: number, r: number, f: (i: number) => void) { const seen = new Set<number>(); for (let j = Math.floor((z - r + HALF) / 16); j <= Math.floor((z + r + HALF) / 16); j++) for (let i = Math.floor((x - r + HALF) / 16); i <= Math.floor((x + r + HALF) / 16); i++) { const a = m.get(j * 128 + i); if (a) for (const q of a) if (!seen.has(q)) { seen.add(q); f(q); } } }
  radius(i: number) { return SPECIES[this.sp[i]].r * this.s[i]; }
  heightOf(i: number) { return SPECIES[this.sp[i]].h * this.s[i]; }
  alive(i: number) { return !(this.flags[i] & (F_FELLED | F_BURNT)) && this.sp[i] !== Sp.Snag && this.sp[i] !== Sp.Burnt; }
  logDist(i: number, x: number, z: number) { const L = this.logs, k = i * 7; return segDist(x, z, L[k], L[k + 2], L[k + 3], L[k + 5]); }
  set(i: number, f: number) { const was = this.flags[i]; this.flags[i] |= f; this.version++; if (f & (F_FELLED | F_BURNT) && !(was & (F_FELLED | F_BURNT))) this.light(i); }
}
export { inEllipse, BOG };
