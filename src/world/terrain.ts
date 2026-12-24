import { Noise } from '../core/noise';
import { clamp, lerp, smooth, spline, segDist, hyp } from '../core/math';
import { BOG, BUMPS, HALF, ISLAND, LAKE, LAKE_LOBES, OUTLET, PLACES, RIDGES, RIVER, SPURS, STREAMS, TRAILS, FLUME, Place } from './layout';

export const HN = 2048;
export interface RiverSample { x: number; z: number; bed: number; w: number; s: number; dx: number; dz: number; slope: number; }
export type Progress = (p: number, label: string) => void;

/** Lake coordinate: < 1 inside, 0 at the deepest. Shared by terrain, water and shaders. */
const LCS = LAKE_LOBES.flatMap((L) => [Math.cos(L[4]), Math.sin(L[4])]);
export function lakeE(x: number, z: number, n?: Noise): number {
  let acc = 0;
  for (let i = 0; i < LAKE_LOBES.length; i++) {
    const L = LAKE_LOBES[i], c = LCS[i * 2], s = LCS[i * 2 + 1], dx = x - L[0], dz = z - L[1];
    const e = hyp((dx * c - dz * s) / L[2], (dx * s + dz * c) / L[3]);
    acc += Math.exp(-7 * e);
  }
  let e = -Math.log(acc + 1e-12) / 7;
  if (n) e += 0.15 * n.fbm(x / 88 + 7, z / 88 - 3, 4, 0.55) * smooth(0.45, 0.9, e);
  return Math.max(0, e);
}
export function bogE(x: number, z: number, n: Noise): number {
  return hyp((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz) + 0.16 * n.fbm(x / 80 - 11, z / 80 + 5, 3);
}

/** Nearest point on a line of points: squared distance, segment, and how far along it. */
let N0 = 0, N1 = 0, N2 = 0;
function near(P: Float64Array, x: number, z: number) { let bd = 1e18, bi = 0, bt = 0; for (let q = 0; q < P.length - 2; q += 2) { const ax = P[q], az = P[q + 1], dx = P[q + 2] - ax, dz = P[q + 3] - az, l2 = dx * dx + dz * dz; let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < bd) { bd = d; bi = q; bt = t; } } N0 = bd; N1 = bi >> 1; N2 = bt; }

export class Terrain {
  h: Float32Array;            // HN x HN heights, texel centres
  noise: Noise;
  river: RiverSample[]; outlet: RiverSample[]; streams: { id: string; name: string; s: RiverSample[] }[];
  /** Nearest river sample index on an 8 m grid, -1 when further than 60 m. */
  rgrid: Int16Array; static RG = 256;
  rockMask: Float32Array;     // 512 x 512, cliffs added by hand
  constructor(public seed: number, progress: Progress = () => {}, lazy = false) { this.noise = new Noise(seed * 7 + 13); if (!lazy) for (const [p, l] of this.stages()) progress(p, l); }
  /** The same work in steps, so a loading screen can breathe between them. */
  *stages(): Generator<[number, string]> {
    this.h = new Float32Array(HN * HN);
    this.rockMask = new Float32Array(512 * 512);
    this.river = sampleRiver(RIVER); this.outlet = sampleRiver(OUTLET);
    this.streams = STREAMS.map((q) => ({ id: q.id, name: q.name, s: sampleRiver(q.pts, 14) }));
    yield [0.02, 'Raising the Comb'];
    const M = 257, macro = this.macro(M);
    yield [0.2, 'Weathering stone'];
    this.detail(macro, M);
    yield [0.55, 'Filling the Mere'];
    this.basins();
    for (const q of this.streams) { this.settle(q.s); this.carve(q.s, null); }
    this.carve(this.river, RIVER); this.carve(this.outlet, OUTLET);
    yield [0.75, 'Walking the trails'];
    for (const p of PLACES) if (p.pad) this.flatten(p);
    for (const t of TRAILS) this.trail(t.pts, t.w, 14);
    this.ditch(FLUME, 0.7, 0.55);
    for (const p of PLACES) if (p.id === 'tower' || p.id === 'kilns' || p.id === 'cellars') this.flatten({ ...p, pad: p.pad! * 0.72, blend: 5, sink: 0 });
    this.rgrid = this.riverGrid();
    yield [1, 'Terrain done'];
  }

  private macro(M: number): Float32Array {
    const out = new Float32Array(M * M), n = this.noise, step = (HALF * 2) / (M - 1);
    const ridges = RIDGES.map((r) => spline(r.pts, 24));
    const spurs = SPURS.map((r) => spline(r, 20));
    const flat = (l: number[][]) => { const a = new Float64Array(l.length * 2); l.forEach((p, i) => { a[i * 2] = p[0]; a[i * 2 + 1] = p[1]; }); return a; }, ridgeF = ridges.map(flat), spurF = spurs.map(flat);
    const box = spurs.map((l) => { const m = Math.max(...l.map((p) => p[3])) * 1.5; return [Math.min(...l.map((p) => p[0])) - m, Math.max(...l.map((p) => p[0])) + m, Math.min(...l.map((p) => p[1])) - m, Math.max(...l.map((p) => p[1])) + m]; });
    const riverX = (z: number) => polyAt(z), bedAt = (z: number) => { let s = 0; for (let k = -4; k <= 4; k++) s += polyBed(z + k * 26); return s / 9; };
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x0 = -HALF + i * step, z0 = -HALF + j * step;
      const x = x0 + 34 * n.fbm(x0 / 240, z0 / 240, 3), z = z0 + 34 * n.fbm(x0 / 240 + 40, z0 / 240 + 9, 3);
      const ax = riverX(z0), bed = bedAt(z0), dx = x0 - ax, d = Math.abs(dx);
      const kw = lerp(1, 0.1, smooth(-190, 310, z0)), ke = lerp(1, 0.62, smooth(-50, 420, z0));
      const k = dx < 0 ? kw : ke;
      let f = bed + 4.2 + (0.02 * d + 0.000042 * d * d) * k + 3.2 * n.fbm(x0 / 210 + 3, z0 / 210, 3);
      let best = f;
      for (let r = 0; r < ridges.length; r++) {
        const pts = ridges[r]; near(ridgeF[r], x, z); const bd = Math.sqrt(N0), bi = N1, bt = N2;
        const a = pts[bi], b = pts[bi + 1];
        const crest = lerp(a[2], b[2], bt), w = lerp(a[3], b[3], bt), c = lerp(a[4], b[4], bt);
        // Outside of the ridge stays high so that the skyline is the ridge itself.
        const side = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
        const inner = hyp(x0, z0) < hyp(a[0], a[1]) || (side > 0) === INNER_POS[r];
        const u = clamp(bd / w);
        let s: number;
        if (!inner) s = 1 - 0.25 * smooth(0, 200, bd);
        else {
          const soft = Math.pow(1 - u, 1.55);
          const cliff = u < 0.09 ? 1 - 0.6 * u : u < 0.2 ? lerp(0.946, 0.55, smooth(0.09, 0.2, u)) : 0.55 * Math.pow(1 - (u - 0.2) / 0.8, 1.35);
          s = lerp(soft, cliff, c * (0.75 + 0.5 * n.n2(x0 / 90, z0 / 90)));
        }
        const hr = f + (crest + 9 * n.fbm(x0 / 120 + 70, z0 / 120, 2) - f) * clamp(s, 0, 1.05);
        best = smax(best, hr, 9);
      }
      // rolling country between the river and the walls
      const open = smooth(24, 110, d) * smooth(1.05, 1.5, lakeE(x0, z0)) * smooth(1.05, 1.6, hyp((x0 - BOG.x) / BOG.rx, (z0 - BOG.z) / BOG.rz));
      best += open * (13 * n.fbm(x0 / 175 + 21, z0 / 175 - 8, 3) + 4);
      for (let v = 0; v < spurs.length; v++) {
        const pts = spurs[v], B = box[v]; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; near(spurF[v], x, z); const bd = Math.sqrt(N0), y = lerp(pts[N1][2], pts[N1 + 1][2], N2), w = lerp(pts[N1][3], pts[N1 + 1][3], N2);
        if (bd < w * 1.5) { const u = bd / (w * 1.5); best = smax(best, best + (y - best) * Math.pow(1 - u, 1.4) * (1 + 0.25 * n.n2(x0 / 60, z0 / 60)), 5); }
      }
      for (const b of BUMPS) { const dd = hyp(x0 - b[0], z0 - b[1]) / b[2]; if (dd < 1) best += b[3] * (1 - dd * dd) * (1 - dd * dd); }
      out[j * M + i] = best;
    }
    return out;
  }

  private detail(m: Float32Array, M: number) {
    const N = 1024, n = this.noise, mid = new Float32Array(N * N), s = (M - 1) / N;
    const at = (i: number, j: number) => m[clamp(j, 0, M - 1) * M + clamp(i, 0, M - 1)];
    const cub = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const fx = (i + 0.5) * s, fz = (j + 0.5) * s, xi = Math.floor(fx), zi = Math.floor(fz), u = fx - xi, v = fz - zi;
      const r = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) r[k] = cub(at(xi - 1, zi + k - 1), at(xi, zi + k - 1), at(xi + 1, zi + k - 1), at(xi + 2, zi + k - 1), u);
      let h = cub(r[0], r[1], r[2], r[3], v);
      const gx = (r[1] - at(xi + 1, zi)) , slope = hyp(at(xi + 1, zi) - at(xi, zi), at(xi, zi + 1) - at(xi, zi)) / 8;
      const x = -HALF + (i + 0.5) * 2, z = -HALF + (j + 0.5) * 2, steep = smooth(0.06, 0.55, slope);
      // gullies on slopes, rolling ground on the floor
      h -= (1.5 + 11 * steep) * n.ridged(x / 118 + gx * 0, z / 118, 4) * (0.35 + 0.65 * steep) - 4 * steep;
      h += (0.9 + 3.2 * steep) * n.fbm(x / 38 + 11, z / 38, 3);
      mid[j * N + i] = h;
    }
    erode(mid, N, 52000, this.seed);
    const H = this.h;
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      const fx = (i + 0.5) / 2 - 0.5, fz = (j + 0.5) / 2 - 0.5, xi = Math.max(0, Math.min(N - 2, Math.floor(fx))), zi = Math.max(0, Math.min(N - 2, Math.floor(fz)));
      const u = clamp(fx - xi), v = clamp(fz - zi), a = zi * N + xi;
      const h = (mid[a] * (1 - u) + mid[a + 1] * u) * (1 - v) + (mid[a + N] * (1 - u) + mid[a + N + 1] * u) * v;
      const x = -HALF + i + 0.5, z = -HALF + j + 0.5;
      H[j * HN + i] = h + 0.34 * n.n2(x / 7.3, z / 7.3) + 0.12 * n.n2(x / 2.7 + 5, z / 2.7);
    }
  }

  private basins() {
    const H = this.h, n = this.noise;
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      const x = -HALF + i + 0.5, z = -HALF + j + 0.5, k = j * HN + i;
      if (Math.abs(x - LAKE.x) < 420 && Math.abs(z - LAKE.z) < 330) {
        const e = lakeE(x, z, n);
        if (e < 1.35) {
          const bed = e < 1 ? -LAKE.depth * Math.pow((1 - e) / 0.78, 1.15) + 0.25 : 0.25 + (e - 1) * 14;
          let h = lerp(Math.min(bed, Math.max(H[k], bed)), Math.max(H[k], 0.7), smooth(1, 1.3, e));
          if (e < 1) h = bed + 0.35 * n.n2(x / 11, z / 11) * smooth(1, 0.8, e);
          const di = hyp(x - ISLAND.x, (z - ISLAND.z) * 1.15) + 5 * n.fbm(x / 22, z / 22, 2);
          if (di < ISLAND.r * 2.1) {
            const top = ISLAND.h * (1 - Math.pow(di / ISLAND.r, 2) * 0.93);
            const skirt = di < ISLAND.r ? top : ISLAND.h * 0.07 - (di - ISLAND.r) * 0.33;
            h = Math.max(h, skirt + 0.3 * n.n2(x / 6, z / 6));
          }
          H[k] = h;
        }
      }
      if (Math.abs(x - BOG.x) < 320 && Math.abs(z - BOG.z) < 260) {
        const e = bogE(x, z, n);
        if (e < 1.3) {
          const hum = 0.42 * n.fbm(x / 9, z / 9, 2) + 0.16;
          const pool = smooth(0.12, 0.34, n.fbm(x / 34 + 90, z / 34, 2)) * smooth(0.95, 0.7, e);
          const y = BOG.y + hum - 1.15 * pool;
          H[k] = lerp(y, Math.max(H[k], BOG.y + 0.4), smooth(0.82, 1.25, e));
        }
      }
    }
  }

  /** Streams find their own bed: always down, just under the ground they cross, down to the written mouth. */
  private settle(s: RiverSample[]) {
    const n = s.length, end = s[n - 1].bed; let y = 1e9;
    for (let i = 0; i < n; i++) {
      let g = 1e9; for (const o of [-2, 0, 2]) g = Math.min(g, this.height(s[i].x - s[i].dz * o, s[i].z + s[i].dx * o));
      const t = smooth(n * 0.72, n - 1, i);
      y = Math.min(y - 0.004, Math.max(end, lerp(g - 0.65, end, t))); s[i].bed = Math.max(end, y);
    }
    for (let i = 0; i < n; i++) s[i].slope = Math.max(0, (s[Math.max(0, i - 3)].bed - s[Math.min(n - 1, i + 3)].bed) / 12);
  }
  private carve(rv: RiverSample[], src: number[][] | null) {
    const R = src ? 46 : 15, H = this.h, seen = new Map<number, [number, number]>();
    for (let q = 0; q < rv.length; q++) {
      const s = rv[q], i0 = Math.max(0, Math.floor(s.x - R + HALF)), i1 = Math.min(HN - 1, Math.ceil(s.x + R + HALF));
      const j0 = Math.max(0, Math.floor(s.z - R + HALF)), j1 = Math.min(HN - 1, Math.ceil(s.z + R + HALF));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = hyp(i + 0.5 - HALF - s.x, j + 0.5 - HALF - s.z);
        if (d > R) continue;
        const k = j * HN + i, o = seen.get(k);
        if (!o || d < o[0]) seen.set(k, [d, q]);
      }
    }
    const n = this.noise;
    for (const [k, [d0, q]] of seen) {
      const s = rv[q], x = (k % HN) + 0.5 - HALF, z = Math.floor(k / HN) + 0.5 - HALF;
      const wall = src ? polyWall(src, q / (rv.length - 1)) : 0;
      const d = d0 + (src ? 1.6 : 0.45) * n.n2(x / 9 + 31, z / 9), w = s.w, h = H[k];
      const inLake = lakeE(x, z) < 0.98;
      if (d < w) { const y = s.bed + (src ? 0.55 : 0.25) * Math.pow(Math.max(0, d) / w, 2) + (src ? 0.22 : 0.08) * n.n2(x / 3.1, z / 3.1); H[k] = inLake ? Math.min(h, y) : y; continue; }
      const rim = s.bed + (src ? 1.25 : 0.5) + wall * smooth(w, w + 11, d);
      const adj = lerp(Math.max(h, rim), h, smooth(src ? w + 16 : w + 3, R, d));
      const bank = s.bed + (src ? 0.5 : 0.25) + (d - w) * s.s;
      H[k] = inLake ? h : lerp(Math.min(adj, bank), adj, smooth(R * 0.55, R, d));
    }
  }

  private flatten(p: Place) {
    const r = p.pad!, b = p.blend!, H = this.h; let sum = 0, n = 0;
    for (let a = 0; a < 24; a++) { const t = a / 24 * 6.283; sum += this.height(p.x + Math.cos(t) * r * 0.6, p.z + Math.sin(t) * r * 0.6); n++; }
    const y = sum / n - (p.sink || 0), R = r + b;
    for (let j = Math.floor(p.z - R + HALF); j <= p.z + R + HALF; j++) for (let i = Math.floor(p.x - R + HALF); i <= p.x + R + HALF; i++) {
      if (i < 0 || j < 0 || i >= HN || j >= HN) continue;
      const d = hyp(i + 0.5 - HALF - p.x, j + 0.5 - HALF - p.z); if (d > R) continue;
      const k = j * HN + i, t = smooth(r, R, d);
      H[k] = lerp(y + (H[k] - y) * 0.06, H[k], t);
    }
  }

  private trail(pts: number[][], w: number, win: number) {
    const s = spline(pts, 2), n = s.length, prof = s.map((p) => this.height(p[0], p[1])), sm = new Float32Array(n), W = Math.round(win / 2);
    for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let k = -W; k <= W; k++) { const q = i + k; if (q < 0 || q >= n) continue; const g = 1 - Math.abs(k) / (W + 1); a += prof[q] * g; c += g; } sm[i] = a / c; }
    // no path is steeper than a loaded person can walk: relax the profile towards a graded one
    const g = 0.42 * 2, f = sm.slice(), b = sm.slice();
    for (let i = 1; i < n; i++) f[i] = clamp(f[i], f[i - 1] - g, f[i - 1] + g);
    for (let i = n - 2; i >= 0; i--) b[i] = clamp(b[i], b[i + 1] - g, b[i + 1] + g);
    for (let i = 0; i < n; i++) sm[i] = (f[i] + b[i]) / 2;
    const H = this.h, done = new Map<number, [number, number]>();
    for (let q = 0; q < n; q++) {
      const [x, z] = s[q]; const r = this.nearRiverRaw(x, z); if (r && r.d < r.s.w + 2.5) continue;
      const R = w + 3.2 + 1.3 * Math.abs(prof[q] - sm[q]);
      for (let j = Math.floor(z - R + HALF); j <= z + R + HALF; j++) for (let i = Math.floor(x - R + HALF); i <= x + R + HALF; i++) {
        if (i < 0 || j < 0 || i >= HN || j >= HN) continue;
        const d = hyp(i + 0.5 - HALF - x, j + 0.5 - HALF - z); if (d > R) continue;
        const k = j * HN + i, o = done.get(k), rel = d / R; if (!o || rel < o[0]) done.set(k, [rel, sm[q]]);
      }
    }
    for (const [k, [d, y]] of done) H[k] = lerp(y - 0.07, H[k], smooth(0.2, 1, d));
  }

  private ditch(pts: number[][], w: number, depth: number) {
    for (const p of spline(pts, 0.8)) {
      const r = this.nearRiverRaw(p[0], p[1]); if (r && r.d < r.s.w + 3) continue;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const a = Math.floor(p[0] + HALF) + i, b = Math.floor(p[1] + HALF) + j; if (a < 0 || b < 0 || a >= HN || b >= HN) continue;
        const d = hyp(i, j), k = b * HN + a; if (d <= w + 1) this.h[k] = Math.min(this.h[k], this.smoothAt(a, b) - depth * (1 - d / (w + 1.4)));
      }
    }
  }
  private smoothAt(i: number, j: number) { let s = 0, c = 0; for (let b = -5; b <= 5; b += 5) for (let a = -5; a <= 5; a += 5) if (a || b) { s += this.h[clamp(j + b, 0, HN - 1) * HN + clamp(i + a, 0, HN - 1)]; c++; } return s / c; }

  private nearRiverRaw(x: number, z: number): { d: number; s: RiverSample } | null {
    let bd = 1e9, bs: RiverSample | null = null;
    for (const rv of [this.river, this.outlet]) for (let i = 0; i < rv.length; i += 2) { const s = rv[i], d = hyp(s.x - x, s.z - z); if (d < bd) { bd = d; bs = s; } }
    return bs && bd < 60 ? { d: bd, s: bs } : null;
  }
  private riverGrid(): Int16Array {
    const G = Terrain.RG, g = new Int16Array(G * G).fill(-1), all = this.river.concat(this.outlet);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = -HALF + (i + 0.5) * 8, z = -HALF + (j + 0.5) * 8; let bd = 64, bi = -1;
      for (let q = 0; q < all.length; q += 3) { const d = hyp(all[q].x - x, all[q].z - z); if (d < bd) { bd = d; bi = q; } }
      g[j * G + i] = bi;
    }
    return g;
  }
  /** Nearest river point within about 55 m: distance to the centre line, sample, and which reach. */
  riverAt(x: number, z: number): { d: number; s: RiverSample; i: number } | null {
    const G = Terrain.RG, i = Math.floor((x + HALF) / 8), j = Math.floor((z + HALF) / 8);
    if (i < 0 || j < 0 || i >= G || j >= G) return null;
    const c = this.rgrid[j * G + i]; if (c < 0) return null;
    const nR = this.river.length, all = c < nR ? this.river : this.outlet, off = c < nR ? 0 : nR; let bd = 1e9, bi = c - off;
    for (let q = Math.max(0, c - off - 8); q <= Math.min(all.length - 1, c - off + 8); q++) { const d = hyp(all[q].x - x, all[q].z - z); if (d < bd) { bd = d; bi = q; } }
    return { d: bd, s: all[bi], i: bi + off };
  }

  height(x: number, z: number): number {
    const fx = clamp(x + HALF - 0.5, 0, HN - 1.001), fz = clamp(z + HALF - 0.5, 0, HN - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * HN + i, H = this.h;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + HN] * (1 - u) + H[k + HN + 1] * u) * v;
  }
  normal(x: number, z: number, e = 1): [number, number, number] {
    const a = this.height(x - e, z) - this.height(x + e, z), b = this.height(x, z - e) - this.height(x, z + e), l = Math.hypot(a, 2 * e, b);
    return [a / l, 2 * e / l, b / l];
  }
  /** Rise over run. */
  slope(x: number, z: number, e = 1.5): number { return hyp(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
}
/** Droplet erosion on a 2 m grid: cuts gullies, fans out silt. */
function erode(h: Float32Array, N: number, drops: number, seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const K = 0.5; // height units per cell
  for (let d = 0; d < drops; d++) {
    let x = 4 + rnd() * (N - 9), y = 4 + rnd() * (N - 9), dx = 0, dy = 0, v = 1, w = 1, sed = 0;
    for (let t = 0; t < 60; t++) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, q = y - j, k = j * N + i;
      const a = h[k], b = h[k + 1], c = h[k + N], e = h[k + N + 1];
      const gx = ((b - a) * (1 - q) + (e - c) * q) * K, gy = ((c - a) * (1 - u) + (e - b) * u) * K, h0 = (a * (1 - u) + b * u) * (1 - q) + (c * (1 - u) + e * u) * q;
      dx = dx * 0.12 - gx * 0.88; dy = dy * 0.12 - gy * 0.88; const l = hyp(dx, dy); if (l < 1e-4) break; dx /= l; dy /= l;
      x += dx; y += dy; if (x < 3 || y < 3 || x > N - 4 || y > N - 4) break;
      const i2 = Math.floor(x), j2 = Math.floor(y), u2 = x - i2, q2 = y - j2, k2 = j2 * N + i2;
      const h1 = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - q2) + (h[k2 + N] * (1 - u2) + h[k2 + N + 1] * u2) * q2, dh = h1 - h0;
      const cap = Math.max(-dh * K, 0.01) * v * w * 5;
      if (sed > cap || dh > 0) {
        const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3; sed -= dep;
        h[k] += dep * (1 - u) * (1 - q); h[k + 1] += dep * u * (1 - q); h[k + N] += dep * (1 - u) * q; h[k + N + 1] += dep * u * q;
      } else {
        const er = Math.min((cap - sed) * 0.3, -dh); sed += er; const p = er / 9;
        for (let b2 = -1; b2 <= 1; b2++) for (let a2 = -1; a2 <= 1; a2++) h[k + b2 * N + a2] -= p;
      }
      v = Math.sqrt(Math.max(0, v * v - dh * K * 4)); w *= 0.975;
    }
  }
}
const smax = (a: number, b: number, k: number) => { const h = clamp(0.5 + 0.5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };
const INNER_POS = [true, true, true, true, true];
function polyAt(z: number): number {
  const p = RIVER; if (z >= p[p.length - 1][1]) return lerp(p[p.length - 1][0], LAKE.x, smooth(440, 560, z));
  for (let i = 0; i < p.length - 1; i++) if (z < p[i + 1][1]) return lerp(p[i][0], p[i + 1][0], clamp((z - p[i][1]) / (p[i + 1][1] - p[i][1])));
  return LAKE.x;
}
function polyBed(z: number): number {
  const p = RIVER; if (z > 300) return 0.2; if (z < p[0][1]) return p[0][2];
  for (let i = 0; i < p.length - 1; i++) if (z < p[i + 1][1]) return lerp(p[i][2], p[i + 1][2], clamp((z - p[i][1]) / (p[i + 1][1] - p[i][1])));
  return 0;
}
function polyWall(src: number[][], t: number): number {
  // control points are close to evenly spaced, so the parameter maps well enough
  const f = t * (src.length - 1), i = Math.min(src.length - 2, Math.floor(f)); return lerp(src[i][5], src[i + 1][5], f - i);
}
export function sampleRiver(src: number[][], amp = 9): RiverSample[] {
  // bends between the control points; the points themselves stay put because places are tied to them
  const mid: number[][] = []; let side = 1;
  for (let i = 0; i < src.length; i++) {
    mid.push(src[i]); if (i === src.length - 1) break;
    const a = src[i], b = src[i + 1], l = hyp(b[0] - a[0], b[1] - a[1]), k = Math.min(amp, l * 0.12) * side; side = -side;
    const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; mid.push(a.map((v, c) => (v + b[c]) / 2 + (c === 0 ? nx * k : c === 1 ? nz * k : 0)));
  }
  const s = spline(mid, 2.0), out: RiverSample[] = [];
  for (let i = 0; i < s.length; i++) {
    const a = s[Math.max(0, i - 2)], b = s[Math.min(s.length - 1, i + 2)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1;
    out.push({ x: s[i][0], z: s[i][1], bed: s[i][2], w: s[i][3], s: s[i][4], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, slope: Math.max(0, (a[2] - b[2]) / l) });
  }
  // the bed never runs uphill
  for (let i = 1; i < out.length; i++) if (out[i].bed > out[i - 1].bed) out[i].bed = out[i - 1].bed;
  return out;
}
