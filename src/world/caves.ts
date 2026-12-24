import { clamp, lerp, smooth } from '../core/math';
import { Noise } from '../core/noise';
import type { Struct } from './structures';

/** A cave is a chain of round-ish rooms and passages. The same chain drives the mesh, the floor and the walls you bump into. */
export interface CaveMesh { p: Float32Array; n: Float32Array; ao: Float32Array; ix: Uint32Array; }
const CELLARS = [[0, 0, 4.3, 1.55], [0, -0.05, 6.6, 1.4], [0.3, -0.7, 9.8, 1.3], [0.9, -1.6, 13.4, 2.6], [1.2, -1.7, 16.2, 3.3], [-1.6, -1.9, 19.4, 1.15], [-4.4, -2.1, 21.6, 1.12], [-7.4, -2.2, 24.4, 2.9], [-8.6, -2.2, 25.8, 2.8]];
export class Cave {
  nodes: number[][]; cum: number[] = [0]; pts: Record<string, number[]> = {}; hole: number[]; noise = new Noise(77);
  constructor(public id: string, public s: Struct) {
    this.nodes = CELLARS.map((n) => [...s.w(n[0], n[1], n[2]), n[3]]); for (let i = 1; i < this.nodes.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.nodes[i][0] - this.nodes[i - 1][0], this.nodes[i][2] - this.nodes[i - 1][2]));
    this.hole = [...s.w(0, 1.05, 7.0), 2.35]; const P = (id: string, x: number, y: number, z: number) => { this.pts[id] = s.w(x, y, z); }; P('store', 3.3, -0.9, 16.4); P('page', 3.0, -0.6, 14.6); P('tally', -9.9, -0.9, 27.4); P('bed', -6.4, -1.9, 25.9); P('inner', -8, -2.2, 25); P('outer', 1, -1.7, 15.6);
  }
  /** Nearest place on the chain: floor height, distance beyond the wall (negative inside), metres from the mouth. */
  at(x: number, z: number): { y: number; out: number; depth: number; cx: number; cz: number; r: number } {
    let best = { y: 0, out: 1e9, depth: 0, cx: 0, cz: 0, r: 1 }; for (let i = 0; i < this.nodes.length - 1; i++) { const a = this.nodes[i], b = this.nodes[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)), cx = a[0] + dx * t, cz = a[2] + dz * t, r = lerp(a[3], b[3], t), o = Math.hypot(x - cx, z - cz) - r; if (o < best.out) best = { y: lerp(a[1], b[1], t), out: o, depth: lerp(this.cum[i], this.cum[i + 1], t), cx, cz, r }; } return best;
  }
  /** True when a body at this height is in the cave rather than on the hill above it. */
  inside(x: number, y: number, z: number): boolean { const n0 = this.nodes[0]; if (Math.hypot(x - n0[0], z - n0[2]) > 36) return false; const q = this.at(x, z); return q.out < 0.2 && q.depth > 0.5 && y < q.y + 2.6 && y > q.y - 2; }
  sdf(x: number, y: number, z: number): number { // positive in rock
    let d = 1e9, fl = -1e9; for (let i = 0; i < this.nodes.length - 1; i++) { const a = this.nodes[i], b = this.nodes[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)), r = lerp(a[3], b[3], t), fy = lerp(a[1], b[1], t), k = Math.hypot(x - a[0] - dx * t, (y - fy - r * 0.62) * 1.08, z - a[2] - dz * t) - r; if (k < d) { d = k; fl = fy; } }
    const n = this.noise; d += 0.34 * n.n3(x * 0.55, y * 0.7, z * 0.55) + 0.13 * n.n3(x * 1.7, y * 1.9, z * 1.7); return Math.max(d, fl - y + 0.05 * n.n2(x * 1.3, z * 1.3));
  }
  mesh(): CaveMesh {
    const h = 0.4, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const n of this.nodes) for (let k = 0; k < 3; k++) { const v = [n[0], n[1], n[2]][k]; lo[k] = Math.min(lo[k], v - n[3] - 1.2); hi[k] = Math.max(hi[k], v + n[3] * (k === 1 ? 1.7 : 1) + 1.2); }
    const N = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / h) + 1), id = (i: number, j: number, k: number) => (k * N[1] + j) * N[0] + i, F = new Float32Array(N[0] * N[1] * N[2]); for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) F[id(i, j, k)] = this.sdf(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    const p: number[] = [], nn: number[] = [], ao: number[] = [], ix: number[] = [], V = new Int32Array(F.length).fill(-1), m = this.s.w(0, 1, 4.75), dir = [this.s.s, this.s.c]; // into the hill
    for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
      let sx = 0, sy = 0, sz = 0, c = 0; const f = (a: number, b: number, d: number) => F[id(i + a, j + b, k + d)]; for (const [a, b] of EDGES) { const u = f(a[0], a[1], a[2]), v = f(b[0], b[1], b[2]); if (u > 0 === v > 0) continue; const t = u / (u - v); sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; c++; } if (!c) continue;
      const x = lo[0] + (i + sx / c) * h, y = lo[1] + (j + sy / c) * h, z = lo[2] + (k + sz / c) * h; V[id(i, j, k)] = p.length / 3; p.push(x, y, z); const e = 0.12, gx = this.sdf(x + e, y, z) - this.sdf(x - e, y, z), gy = this.sdf(x, y + e, z) - this.sdf(x, y - e, z), gz = this.sdf(x, y, z + e) - this.sdf(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; nn.push(-gx / l, -gy / l, -gz / l);
      const q = this.at(x, z); ao.push(0.9 * Math.exp(-Math.max(0, q.depth - 1) / 3.6) * smooth(3.2, 0.6, q.depth > 3 ? 3 : 0) + 0.9 * Math.exp(-Math.max(0, q.depth - 1) / 3.6) * 0.5);
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const cx = (p[a * 3] + p[c * 3]) / 2, cz = (p[a * 3 + 2] + p[c * 3 + 2]) / 2; if ((cx - m[0]) * dir[0] + (cz - m[2]) * dir[1] < 0) return; flip ? ix.push(a, c, b, a, d, c) : ix.push(a, b, c, a, c, d); };
    for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) { const a = F[id(i, j, k)]; if (a > 0 !== F[id(i + 1, j, k)] > 0) quad(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)], a > 0); if (a > 0 !== F[id(i, j + 1, k)] > 0) quad(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)], a > 0); if (a > 0 !== F[id(i, j, k + 1)] > 0) quad(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)], a > 0); }
    return { p: Float32Array.from(p), n: Float32Array.from(nn), ao: Float32Array.from(ao), ix: Uint32Array.from(ix) };
  }
}
const EDGES: number[][][] = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([[a & 1, (a >> 1) & 1, a >> 2], [(a | b) & 1, ((a | b) >> 1) & 1, (a | b) >> 2]]);
