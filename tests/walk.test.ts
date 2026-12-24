import { go, ok, test } from './kit';
import { world } from './driver';
import { Game, defaultOpts, noInput } from '../src/game';
import { PLACES } from '../src/world/layout';

/** Finds a way over the whole map with the ranger's own limits for slope, water, walls and trunks, and then really walks it. */
class Walker {
  C = 2; N = 992; cost = new Float32Array(this.N * this.N); solid = new Int8Array(this.N * this.N); shut = new Set<number>(); X = (i: number) => -992 + (i + 0.5) * this.C;
  constructor(public g: Game) { const T = g.w.terrain, N = this.N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = this.X(i), z = this.X(j), s = T.slope(x, z); if (s > 1.05) continue; const q = g.hydro.at(x, z) as any, d = q ? q.depth ?? q.y - T.height(x, z) : 0; if (d <= 0.8) this.cost[j * N + i] = 1 + s * s * 5 + (d > 0.05 ? 2 + d * 6 : 0); } }
  free(k: number) { if (!this.solid[k]) { const x = this.X(k % this.N), z = this.X(Math.floor(k / this.N)), y = this.g.w.terrain.height(x, z), q = this.g.w.solids.zoneAt(x, y + 0.8, z); this.solid[k] = (this.g as any).taken(x, y, z) || (q && q.indoor > 0.3) ? 2 : 1; } return this.solid[k] === 1 && !this.shut.has(k); }
  near(x: number, z: number, ok: (k: number) => boolean = () => true) { let best = -1, bd = 1e9; const ci = Math.round((x + 992) / this.C - 0.5), cj = Math.round((z + 992) / this.C - 0.5); for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const i = ci + a, j = cj + b, k = j * this.N + i; if (i < 0 || j < 0 || i >= this.N || j >= this.N || !this.cost[k] || !this.free(k) || !ok(k)) continue; const d = Math.hypot(this.X(i) - x, this.X(j) - z); if (d < bd) { bd = d; best = k; } } return best; }
  /** The cheapest way from here to every place there is one to. */
  from(x: number, z: number) {
    const N = this.N, D = new Float64Array(N * N).fill(1e9), back = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), hk: number[] = [], hd: number[] = []; const push = (k: number, d: number) => { let i = hk.length; hk.push(k); hd.push(d); while (i) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hk[i] = hk[p]; hd[i] = hd[p]; i = p; } hk[i] = k; hd[i] = d; };
    const pop = () => { const r = hk[0], k = hk.pop()!, d = hd.pop()!, n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hd[c + 1] < hd[c]) c++; if (hd[c] >= d) break; hk[i] = hk[c]; hd[i] = hd[c]; i = c; } hk[i] = k; hd[i] = d; } return r; };
    const s = this.near(x, z); D[s] = 0; push(s, 0); while (hk.length) { const k = pop(); if (done[k]) continue; done[k] = 1; const i = k % N, j = Math.floor(k / N); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= N || j + b >= N) continue; const m = (j + b) * N + i + a; if (!this.cost[m] || done[m]) continue; const e = D[k] + Math.hypot(a, b) * this.C * this.cost[m]; if (e < D[m] && this.free(m)) { D[m] = e; back[m] = k; push(m, e); } } }
    return (px: number, pz: number) => { let k = this.near(px, pz, (q) => !!done[q]); if (k < 0) return null; const P: number[][] = []; for (; k >= 0; k = back[k]) P.push([this.X(k % N), this.X(Math.floor(k / N))]); return P.reverse(); };
  }
  /** Walks it. Where the ranger is wedged for some seconds, that spot is given up and another way is looked for. */
  walk(P: number[][], x: number, z: number, near: number): string {
    const g = this.g; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); let q = 0, bt = 0, again = 0; for (let n = 0; n < 90 + L * 1.6; n += 0.05) {
      if (Math.hypot(x - g.p.x, z - g.p.z) < near) return ''; for (let k = Math.min(P.length - 1, q + 6); k > q; k--) if (Math.hypot(P[k][0] - g.p.x, P[k][1] - g.p.z) < 1.7) { q = k; bt = n; break; } if (n - bt > 9) { if (++again > 6) break; for (let k = q; k < q + 3 && k < P.length; k++) this.shut.add(this.near(P[k][0], P[k][1])); const W = this.from(g.p.x, g.p.z)(x, z); if (!W) return 'no other way'; P = W; q = 0; bt = n; }
      const t = P[Math.min(P.length - 1, q + 1)]; let a = Math.atan2(-(t[0] - g.p.x), -(t[1] - g.p.z)); if (n - bt > 2.5) a += [0.9, -0.9, 1.5, -1.5][Math.floor(n / 1.1) % 4]; g.p.yaw = a; g.step(0.05, { ...noInput(), mz: 1, run: true, jump: n - bt > 1.4 && Math.floor(n * 20) % 24 === 0 });
      if (Math.floor(n * 20) % 10 === 0) { const b = g.body; b.core = 37; b.water = b.food = b.rest = b.reserve = b.blood = 1; b.inj.length = 0; b.outer = b.inner = 0; g.p.stamina = 1; g.choice = null; g.over = null; } }
    return `${Math.hypot(x - g.p.x, z - g.p.z).toFixed(0)} m short, at ${g.p.x.toFixed(0)}, ${g.p.z.toFixed(0)}`;
  }
}
const tour = (seed: number, day: number) => {
  const a = world(1987), w = world(seed), T = w.terrain, n = Math.min(a.trees.n, w.trees.n); if (seed !== 1987) { let moved = 0, off = 0; for (let i = 0; i < n; i++) if (Math.hypot(a.trees.x[i] - w.trees.x[i], a.trees.z[i] - w.trees.z[i]) > 1) moved++; ok(moved > n * 0.3, `only ${moved} of ${n} trees differ`); for (const p of PLACES) off = Math.max(off, Math.abs(a.terrain.height(p.x, p.z) - T.height(p.x, p.z))); ok(off < 9, `a landmark is ${off.toFixed(1)} m higher or lower`); }
  const g = new Game(defaultOpts('ranger'), seed, undefined, w); g.story.rescue = () => true; g.skip(day * 24 + 9 - g.time); const c = PLACES.find((p) => p.id === 'cabin')!, W = new Walker(g), way = W.from(c.x + 9, c.z + 9), bad: string[] = [], wet: string[] = []; let there = 0; for (const p of PLACES) { if (p === c) continue; const P = way(p.x, p.z); if (!P) { wet.push(p.id); continue; } g.p.put(P[0][0], P[0][1], 0); const why = W.walk(P, p.x, p.z, Math.max(8, (p.pad ?? 0) + 4)); if (why) bad.push(`${p.id}: ${why}`); else there++; }
  ok(!bad.length, bad.join('; ')); ok(wet.length <= 2 && wet.every((id) => g.hydro.at(PLACES.find((p) => p.id === id)!.x, PLACES.find((p) => p.id === id)!.z) || id === 'island'), `no way to ${wet.join()}`); return `${there} landmarks reached on foot from the cabin; ${wet.length} lie in the lake`;
};
test('I can walk from the cabin to every landmark on land', () => tour(1987, 12));
test('another number: the same land with other trees, and every landmark can still be walked to', () => tour(4711, 23));
export { go };
