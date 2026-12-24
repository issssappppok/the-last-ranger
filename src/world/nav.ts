import { clamp } from '../core/math';
import { HALF, TRAILS } from './layout';
import { spline } from '../core/math';
import type { Terrain } from './terrain';
import { bogE, lakeE } from './terrain';

/** Coarse path finding (16 m cells) for animals and people. Cost comes from slope, water and, for people, trails. */
export const NC = 16, NG = 128;
export class Nav {
  slope = new Float32Array(NG * NG); water = new Uint8Array(NG * NG); trail = new Uint8Array(NG * NG); private g = new Float32Array(NG * NG); private from = new Int32Array(NG * NG); private seen = new Int32Array(NG * NG); private shut = new Int32Array(NG * NG); private tick = 0;
  constructor(public t: Terrain) {
    for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const x = -HALF + (i + 0.5) * NC, z = -HALF + (j + 0.5) * NC, k = j * NG + i; let s = 0; for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) s += t.slope(clamp(x + a, -1020, 1020), clamp(z + b, -1020, 1020), 3) / 5; this.slope[k] = s; const e = lakeE(x, z, t.noise), r = t.riverAt(x, z); this.water[k] = e < 0.93 ? 2 : r && r.d < r.s.w + 3 ? 1 : bogE(x, z, t.noise) < 0.8 ? 3 : 0; }
    for (const tr of TRAILS) for (const p of spline(tr.pts, 6)) { const k = this.idx(p[0], p[1]); if (k >= 0) this.trail[k] = 1; }
  }
  idx(x: number, z: number) { const i = Math.floor((x + HALF) / NC), j = Math.floor((z + HALF) / NC); return i < 0 || j < 0 || i >= NG || j >= NG ? -1 : j * NG + i; }
  /** Returns way points in world space, or a straight line if nothing better exists. ice: the lake carries. */
  path(x0: number, z0: number, x1: number, z1: number, who: 'deer' | 'wolf' | 'bear' | 'man', ice = false, limit = 5200): number[][] {
    const a = this.idx(x0, z0), b = this.idx(x1, z1); if (a < 0 || b < 0 || a === b) return [[x1, z1]]; this.tick++; const { g, from, seen } = this, T = this.tick, bx = b % NG, by = Math.floor(b / NG), h = (k: number) => Math.hypot(k % NG - bx, Math.floor(k / NG) - by); const hk: number[] = [a], hf: number[] = [h(a)]; g[a] = 0; from[a] = -1; seen[a] = T; const shut = this.shut;
    const push = (k: number, f: number) => { let i = hk.length; hk.push(k); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; } hk[i] = k; hf[i] = f; };
    const pop = () => { const r = hk[0], k = hk.pop()!, f = hf.pop()!, n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hk[i] = hk[c]; hf[i] = hf[c]; i = c; } hk[i] = k; hf[i] = f; } return r; };
    const cost = (k: number) => { const s = this.slope[k], w = this.water[k]; let c = 1 + s * s * (who === 'man' ? 9 : 4) + (s > 1.1 ? 14 : 0); if (w === 2 && !ice) c += who === 'bear' ? 3 : 26; if (w === 1) c += who === 'man' ? 12 : 2.2; if (w === 3) c += who === 'bear' ? 0.4 : 1.6; if (who === 'man' && this.trail[k]) c *= 0.36; return c; };
    let best = a, bh = h(a), n = 0; const mn = who === 'man' ? 0.36 : 1;
    while (hk.length && n < limit) { const k = pop(); if (shut[k] === T) continue; shut[k] = T; n++; if (k === b) { best = b; break; } const hh = h(k); if (hh < bh) { bh = hh; best = k; } const i = k % NG, j = Math.floor(k / NG); for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const u = i + p, v = j + q; if (u < 1 || v < 1 || u >= NG - 1 || v >= NG - 1) continue; const m = v * NG + u; if (shut[m] === T) continue; const d = g[k] + cost(m) * (p && q ? 1.414 : 1); if (seen[m] === T && d >= g[m]) continue; seen[m] = T; g[m] = d; from[m] = k; push(m, d + h(m) * mn); } }
    const out: number[][] = [[x1, z1]]; let k = best, c = 0; while (k !== a && k >= 0 && c++ < 600) { k = from[k]; if (k !== a && k >= 0 && c % 2 === 0) out.push([-HALF + (k % NG + 0.5) * NC, -HALF + (Math.floor(k / NG) + 0.5) * NC]); } return out.reverse();
  }
}
