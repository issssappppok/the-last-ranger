import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { Actor, C3, Hide, K, Ring, joint, leg, nil, unscale } from './skin';

/** Four-legged animals. Forward is -z. Bones: 0 hips, 1 chest, 2 neck, 3 head, 4 tail, 5-7 fore left, 8-10 fore right, 11-13 hind left, 14-16 hind right, 17 ears. */
type P3 = number[];
interface Quad { J: P3[]; fore: P3[]; hind: P3[]; stride: number; duty: number; neckDown: number; headDown: number; stretch: number; lieY: number; deadY: number; geo: (o: any) => THREE.BufferGeometry; }
const mul = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k], mixc = (a: C3, b: C3, k: number): C3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** z, y, rx, ry, bone weight from b to b2 */
const spine = (l: number[][], b: number, b2: number, top: C3, bot: C3, sh = 0): Ring[] => l.map(([z, y, rx, ry, w = 0]) => ({ p: [0, y, z], rx, ry, b, b2, w, top, bot, sh }));
const limb = (h: Hide, J: P3[], r: number[][], root: number, b0: number, col: C3[], foot: Ring[] | null, sh = 0) => {
  const R: Ring[] = [], at = (a: P3, b: P3, t: number) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; const push = (p: P3, rr: number[], b: number, b2: number, w: number, c: C3) => R.push({ p, rx: rr[0], ry: rr[1], b, b2, w, top: c, sh });
  push(at(J[0], J[1], -0.25), r[0].map((v) => v * 0.8), root, b0, 0.25, col[0]); push(J[0], r[0], root, b0, 0.55, col[0]); push(at(J[0], J[1], 0.55), r[1], root, b0, 0.92, col[0]); push(J[1], r[2], b0, b0 + 1, 0.5, col[0]); push(at(J[1], J[2], 0.5), r[3], b0 + 1, b0 + 1, 0, col[1]); push(J[2], r[4], b0 + 1, b0 + 2, 0.5, col[1]); push(at(J[2], J[3], 0.5), r[5], b0 + 2, b0 + 2, 0, col[2]); push(at(J[2], J[3], 0.9), r[6], b0 + 2, b0 + 2, 0, col[2]); if (foot) for (const f of foot) R.push({ ...f, p: [J[3][0], f.p[1], J[3][2] + f.p[2]], b: b0 + 2, b2: b0 + 2, w: 0 }); h.loft(R, 9);
};
const both = (h: Hide, f: () => void, map: (b: number) => number) => { const n = h.p.length / 3; f(); h.mirror(n, map); };
const arm = (b: number) => (b >= 5 && b <= 7 ? b + 3 : b >= 11 && b <= 13 ? b + 3 : b);
const ear = (h: Hide, p: P3, q: P3, w: number, c: C3, inn: C3, t = 0.012) => { const at = (k: number) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)]; h.loft([[0, 0.45], [0.25, 0.95], [0.55, 1], [0.82, 0.62], [1, 0.06]].map(([k, r]) => ({ p: at(k), rx: w * r, ry: t * (1.2 - k), top: inn, bot: c, b: 17 })), 7, [true, true], [0, 0.2, -1]); };
const eyes = (h: Hide, x: number, y: number, z: number, r: number, b = 3) => { for (const s of [-1, 1]) h.ball([x * s, y, z], r, [0.012, 0.009, 0.007], b, K.Eye, 7); };

// ------------------------------------------------------------------ deer
const DJ: P3[] = [[0, 0.95, 0.36], [0, 0.97, -0.08], [0, 1.08, -0.46], [0, 1.53, -0.74], [0, 1.08, 0.6]];
const dF: P3[] = [[-0.1, 0.88, -0.42], [-0.115, 0.66, -0.33], [-0.1, 0.37, -0.385], [-0.1, 0, -0.4]], dH: P3[] = [[-0.1, 0.93, 0.4], [-0.125, 0.67, 0.29], [-0.1, 0.44, 0.55], [-0.1, 0, 0.5]];
const DEER: Quad = { J: DJ, fore: dF, hind: dH, stride: 1.45, duty: 0.6, neckDown: -1.86, headDown: 0.5, stretch: 1.24, lieY: 0.56, deadY: 0.17, geo: (o) => {
  const h = new Hide(), t: C3 = o.m ? [0.17, 0.098, 0.056] : [0.205, 0.122, 0.068], b: C3 = [0.3, 0.225, 0.155], dk = mul(t, 0.62), wh: C3 = [0.46, 0.4, 0.31];
  h.loft([...spine([[0.66, 1.0, 0.03, 0.05], [0.62, 1.0, 0.115, 0.15], [0.5, 1.005, 0.17, 0.205], [0.3, 0.99, 0.185, 0.225, 0.15], [0.08, 0.965, 0.19, 0.235, 0.5], [-0.16, 0.95, 0.187, 0.25, 0.85], [-0.36, 0.97, 0.165, 0.262, 1], [-0.52, 1.01, 0.115, 0.2, 1], [-0.6, 1.02, 0.05, 0.11, 1]], 0, 1, t, b)].map((r, i) => (i < 2 ? { ...r, top: wh, bot: wh } : r)), 14);
  const m = o.m ? 1.28 : 1; h.loft([...spine([[-0.3, 1.02, 0.11 * m, 0.19], [-0.46, 1.12, 0.1 * m, 0.17 * m, 0.4], [-0.56, 1.25, 0.082 * m, 0.13 * m, 0.95], [-0.65, 1.39, 0.07 * m, 0.105 * m, 1], [-0.72, 1.5, 0.064, 0.088, 1]], 1, 2, t, mul(b, 0.8), o.m ? 0.22 : 0.05), ...spine([[-0.755, 1.575, 0.05, 0.062, 0.8]], 2, 3, t, b)], 12);
  h.loft([{ z: -0.68, y: 1.565, r: 0.045, q: 0.045 }, { z: -0.74, y: 1.575, r: 0.07, q: 0.076 }, { z: -0.82, y: 1.555, r: 0.067, q: 0.072 }, { z: -0.91, y: 1.51, r: 0.049, q: 0.056 }, { z: -1.0, y: 1.465, r: 0.037, q: 0.042 }, { z: -1.065, y: 1.435, r: 0.035, q: 0.034 }, { z: -1.09, y: 1.425, r: 0.018, q: 0.018 }].map((q, i) => ({ p: [0, q.y, q.z], rx: q.r, ry: q.q, b: 3, top: i > 4 ? [0.03, 0.024, 0.02] as C3 : i > 3 ? dk : t, bot: i > 4 ? [0.05, 0.04, 0.034] as C3 : b })), 10); eyes(h, 0.062, 1.575, -0.81, 0.0165);
  both(h, () => ear(h, [-0.052, 1.63, -0.725], [-0.185, 1.74, -0.69], 0.043, t, wh), arm);
  const hoof: Ring[] = [{ p: [0, 0.055, 0], rx: 0.024, ry: 0.028, top: dk }, { p: [0, 0.045, -0.008], rx: 0.029, ry: 0.036, top: [0.02, 0.017, 0.014], k: K.Horn }, { p: [0, 0, -0.02], rx: 0.033, ry: 0.045, top: [0.02, 0.017, 0.014], k: K.Horn }];
  both(h, () => { limb(h, dF, [[0.07, 0.12], [0.06, 0.085], [0.042, 0.055], [0.03, 0.036], [0.027, 0.032], [0.018, 0.022], [0.022, 0.025]], 1, 5, [t, mul(t, 0.95), dk], hoof); limb(h, dH, [[0.09, 0.17], [0.08, 0.14], [0.055, 0.088], [0.033, 0.045], [0.028, 0.036], [0.02, 0.025], [0.023, 0.027]], 0, 11, [t, mul(t, 0.95), dk], hoof); }, arm);
  h.loft([[1.09, 0.61, 0.03], [1.05, 0.68, 0.035], [0.97, 0.72, 0.026], [0.93, 0.725, 0.006]].map(([y, z, r]) => ({ p: [0, y, z], rx: r, ry: r * 0.7, b: 4, top: t, bot: wh })), 7);
  if (o.antler) { const a: C3 = [0.17, 0.115, 0.07], tip: C3 = [0.42, 0.36, 0.27], beam = (l: number[][], r0: number, r1: number) => h.loft(l.map((p, i) => ({ p, rx: lerp(r0, r1, i / (l.length - 1)), ry: lerp(r0, r1, i / (l.length - 1)), b: 3, k: K.Horn, top: mixc(a, tip, i / (l.length - 1)) })), 6); both(h, () => { beam([[-0.035, 1.63, -0.745], [-0.1, 1.75, -0.7], [-0.23, 1.9, -0.62], [-0.33, 2.08, -0.6], [-0.33, 2.24, -0.68], [-0.27, 2.34, -0.76]], 0.02, 0.008); beam([[-0.06, 1.68, -0.73], [-0.1, 1.72, -0.84], [-0.13, 1.8, -0.93]], 0.014, 0.004); beam([[-0.21, 1.87, -0.64], [-0.26, 1.93, -0.76], [-0.28, 2.02, -0.83]], 0.013, 0.004); beam([[-0.33, 2.1, -0.61], [-0.41, 2.2, -0.62], [-0.45, 2.32, -0.66]], 0.013, 0.004); beam([[-0.33, 2.22, -0.66], [-0.37, 2.33, -0.74]], 0.01, 0.004); }, arm); }
  return h.build(); } };

// ------------------------------------------------------------------ wolf, fox, dog-shaped things
const wolfish = (s: { col: C3; bot: C3; leg: C3; k: number; ruff: number; tail: number; tip: C3; muz: C3; earw: number; thin: number }): Quad => {
  const J: P3[] = [[0, 0.68, 0.3], [0, 0.69, -0.05], [0, 0.74, -0.36], [0, 0.9, -0.58], [0, 0.72, 0.46]], F: P3[] = [[-0.075, 0.62, -0.33], [-0.09, 0.45, -0.27], [-0.075, 0.21, -0.315], [-0.075, 0, -0.33]], H: P3[] = [[-0.075, 0.64, 0.32], [-0.09, 0.44, 0.22], [-0.075, 0.25, 0.44], [-0.075, 0, 0.4]];
  return { J, fore: F, hind: H, stride: 1.25, duty: 0.58, neckDown: -1.25, headDown: 0.35, stretch: 1.1, lieY: 0.44, deadY: 0.12, geo: () => {
    const h = new Hide(), t = s.col, b = s.bot, r = s.ruff, g = s.thin;
    h.loft(spine([[0.5, 0.67, 0.03, 0.05], [0.45, 0.68, 0.09 * g, 0.11], [0.32, 0.68, 0.115 * g, 0.145], [0.12, 0.665, 0.115 * g, 0.145, 0.3], [-0.08, 0.65, 0.128 * g, 0.175, 0.75], [-0.27, 0.655, 0.13 * g, 0.195, 1], [-0.4, 0.685, 0.1 * g, 0.16, 1], [-0.47, 0.69, 0.04, 0.08, 1]], 0, 1, t, b, 0.13), 13);
    h.loft([...spine([[-0.2, 0.71, 0.1 * r, 0.15 * r], [-0.33, 0.745, 0.115 * r, 0.155 * r, 0.3], [-0.43, 0.79, 0.11 * r, 0.14 * r, 0.85], [-0.52, 0.85, 0.092 * r, 0.112 * r, 1], [-0.58, 0.895, 0.07, 0.082, 1]], 1, 2, mul(t, 0.9), b, 0.26)], 12);
    h.loft([[-0.53, 0.9, 0.05, 0.05], [-0.58, 0.915, 0.076, 0.074], [-0.65, 0.915, 0.074, 0.07], [-0.71, 0.89, 0.05, 0.05], [-0.77, 0.87, 0.035, 0.036], [-0.83, 0.858, 0.03, 0.03], [-0.855, 0.858, 0.016, 0.016]].map(([z, y, rx, ry], i) => ({ p: [0, y, z], rx, ry, b: 3, top: i > 5 ? [0.012, 0.01, 0.01] as C3 : i > 3 ? s.muz : t, bot: i > 5 ? [0.012, 0.01, 0.01] as C3 : b, sh: i < 3 ? 0.08 : 0 })), 10); eyes(h, 0.042, 0.922, -0.685, 0.0115);
    both(h, () => ear(h, [-0.045, 0.965, -0.585], [-0.068, 1.075, -0.575], s.earw, mul(t, 0.7), mul(b, 0.7), 0.014), arm); const paw: Ring[] = [{ p: [0, 0.045, 0], rx: 0.026, ry: 0.03, top: s.leg }, { p: [0, 0.022, -0.018], rx: 0.036, ry: 0.05, top: s.leg }, { p: [0, 0, -0.022], rx: 0.034, ry: 0.05, top: mul(s.leg, 0.6) }];
    both(h, () => { limb(h, F, [[0.05, 0.1], [0.045, 0.072], [0.036, 0.046], [0.028, 0.034], [0.026, 0.03], [0.021, 0.025], [0.024, 0.028]], 1, 5, [mixc(t, b, 0.35), s.leg, s.leg], paw, 0.06); limb(h, H, [[0.06, 0.13], [0.058, 0.112], [0.042, 0.066], [0.028, 0.038], [0.025, 0.031], [0.02, 0.024], [0.024, 0.027]], 0, 11, [mixc(t, b, 0.2), s.leg, s.leg], paw, 0.06); }, arm);
    const T = s.tail; h.loft([[0.7, 0.47, 0.028], [0.655, 0.55, 0.05], [0.57, 0.62, 0.062], [0.47, 0.665, 0.063], [0.37, 0.69, 0.046], [0.3, 0.7, 0.008]].map(([y, z, q], i) => ({ p: [0, 0.72 - (0.72 - y) * T, 0.46 + (z - 0.46) * T], rx: q * (T > 1.05 ? 1.35 : 1), ry: q * (T > 1.05 ? 1.35 : 1), b: 4, top: i > 3 ? s.tip : mul(t, 0.85), bot: i > 3 ? s.tip : b, sh: 0.2 })), 9);
    return h.build(); } };
};
const WOLF = wolfish({ col: [0.115, 0.105, 0.092], bot: [0.33, 0.3, 0.25], leg: [0.27, 0.235, 0.185], k: 1, ruff: 1.12, tail: 1, tip: [0.03, 0.028, 0.026], muz: [0.24, 0.21, 0.17], earw: 0.034, thin: 1 });
const FOX = wolfish({ col: [0.4, 0.145, 0.04], bot: [0.52, 0.47, 0.41], leg: [0.03, 0.022, 0.018], k: 1, ruff: 0.94, tail: 1.45, tip: [0.62, 0.59, 0.54], muz: [0.42, 0.2, 0.09], earw: 0.048, thin: 0.82 });

// ------------------------------------------------------------------ bear
const bJ: P3[] = [[0, 0.82, 0.48], [0, 0.86, -0.05], [0, 0.93, -0.55], [0, 0.95, -0.82], [0, 0.95, 0.8]], bF: P3[] = [[-0.2, 0.78, -0.48], [-0.235, 0.53, -0.4], [-0.21, 0.2, -0.47], [-0.21, 0, -0.5]], bH: P3[] = [[-0.19, 0.78, 0.48], [-0.24, 0.5, 0.36], [-0.21, 0.2, 0.58], [-0.21, 0, 0.52]];
const BEAR: Quad = { J: bJ, fore: bF, hind: bH, stride: 1.25, duty: 0.64, neckDown: -0.95, headDown: 0.25, stretch: 1.05, lieY: 0.52, deadY: 0.3, geo: () => {
  const h = new Hide(), t: C3 = [0.042, 0.026, 0.016], b: C3 = [0.025, 0.016, 0.011], m: C3 = [0.112, 0.076, 0.048], tp: C3 = [0.07, 0.046, 0.028], fl: C3 = [0.034, 0.021, 0.013];
  /* low round rump, a dip, the great hump over the shoulders, and a belly that hangs */
  h.loft(spine([[0.86, 0.78, 0.07, 0.1], [0.79, 0.79, 0.24, 0.25], [0.62, 0.8, 0.325, 0.33], [0.36, 0.785, 0.355, 0.355, 0.2], [0.08, 0.775, 0.365, 0.375, 0.5], [-0.18, 0.815, 0.36, 0.41, 0.85], [-0.38, 0.885, 0.34, 0.435, 1], [-0.54, 0.92, 0.295, 0.39, 1], [-0.68, 0.92, 0.16, 0.22, 1]], 0, 1, tp, fl, 0.1), 16);
  h.loft([...spine([[-0.42, 0.97, 0.27, 0.33], [-0.58, 0.985, 0.26, 0.285, 0.5], [-0.7, 0.985, 0.232, 0.24, 1], [-0.82, 0.985, 0.2, 0.2, 1]], 1, 2, tp, fl, 0.13)], 14);
  /* a broad round skull, a clear step down to a short square muzzle */
  h.loft([[-0.75, 0.99, 0.15, 0.15], [-0.83, 1.005, 0.2, 0.182], [-0.91, 1.005, 0.197, 0.172], [-0.975, 0.985, 0.165, 0.142], [-1.02, 0.95, 0.112, 0.108], [-1.09, 0.925, 0.09, 0.09], [-1.165, 0.915, 0.08, 0.077], [-1.205, 0.925, 0.05, 0.046], [-1.215, 0.928, 0.012, 0.012]].map(([z, y, rx, ry], i) => ({ p: [0, y, z], rx, ry, b: 3, top: i > 6 ? [0.012, 0.01, 0.01] as C3 : i > 3 ? m : i > 2 ? mixc(t, m, 0.45) : t, bot: i > 6 ? [0.012, 0.01, 0.01] as C3 : i > 3 ? mul(m, 0.8) : fl, sh: i < 3 ? 0.08 : i < 4 ? 0.04 : 0 })), 13); eyes(h, 0.088, 1.02, -1.005, 0.0135);
  both(h, () => ear(h, [-0.128, 1.13, -0.84], [-0.19, 1.232, -0.825], 0.068, t, mul(t, 0.6), 0.036), arm); const paw: Ring[] = [{ p: [0, 0.12, 0], rx: 0.112, ry: 0.115, top: b }, { p: [0, 0.055, -0.045], rx: 0.122, ry: 0.165, top: b }, { p: [0, 0, -0.05], rx: 0.115, ry: 0.165, top: mul(b, 0.6) }];
  both(h, () => { limb(h, bF, [[0.16, 0.27], [0.165, 0.235], [0.152, 0.185], [0.136, 0.152], [0.12, 0.13], [0.11, 0.116], [0.11, 0.115]], 1, 5, [t, b, b], paw, 0.1); limb(h, bH, [[0.18, 0.29], [0.185, 0.27], [0.165, 0.21], [0.134, 0.15], [0.112, 0.122], [0.106, 0.112], [0.108, 0.114]], 0, 11, [t, b, b], paw, 0.1); for (const L of [bF, bH]) for (let i = -2; i <= 2; i++) h.loft([[0, 0.05], [0.5, 0.045], [1, 0.008]].map(([k, y]) => ({ p: [L[3][0] + i * 0.043, y as number, L[3][2] - 0.19 - 0.08 * (k as number)], rx: 0.0105 * (1.1 - (k as number)), ry: 0.011 * (1.1 - (k as number)), b: L === bF ? 7 : 13, top: [0.1, 0.085, 0.065] as C3, k: K.Horn })), 5); }, arm);
  h.loft([[0.93, 0.8, 0.05], [0.88, 0.88, 0.055], [0.83, 0.91, 0.01]].map(([y, z, r]) => ({ p: [0, y, z], rx: r, ry: r, b: 4, top: t })), 7); return h.build(); } };

// ------------------------------------------------------------------ hare
const hJ: P3[] = [[0, 0.17, 0.1], [0, 0.185, -0.02], [0, 0.21, -0.12], [0, 0.265, -0.165], [0, 0.17, 0.2]], hF: P3[] = [[-0.032, 0.15, -0.11], [-0.038, 0.1, -0.085], [-0.032, 0.045, -0.105], [-0.032, 0, -0.115]], hH: P3[] = [[-0.05, 0.16, 0.1], [-0.072, 0.11, 0.0], [-0.062, 0.045, 0.15], [-0.062, 0, 0.03]];
const HARE: Quad = { J: hJ, fore: hF, hind: hH, stride: 0.9, duty: 0.4, neckDown: -0.75, headDown: 0.2, stretch: 1, lieY: 0.06, deadY: 0.05, geo: () => {
  const h = new Hide(), t: C3 = [0.2, 0.14, 0.085], b: C3 = [0.42, 0.37, 0.3];
  h.loft(spine([[0.215, 0.15, 0.02, 0.025], [0.18, 0.165, 0.065, 0.08], [0.09, 0.18, 0.082, 0.102], [-0.01, 0.18, 0.072, 0.09, 0.5], [-0.09, 0.185, 0.058, 0.075, 1], [-0.145, 0.19, 0.025, 0.04, 1]], 0, 1, t, b, 0.06), 11); h.loft(spine([[-0.08, 0.2, 0.05, 0.062], [-0.125, 0.232, 0.042, 0.05, 0.6], [-0.165, 0.265, 0.036, 0.04, 1]], 1, 2, t, b, 0.05), 9);
  h.loft([[-0.135, 0.272, 0.028, 0.03], [-0.17, 0.282, 0.04, 0.042], [-0.215, 0.272, 0.034, 0.036], [-0.25, 0.258, 0.022, 0.024], [-0.268, 0.254, 0.008, 0.008]].map(([z, y, rx, ry]) => ({ p: [0, y, z], rx, ry, b: 3, top: t, bot: b })), 9); eyes(h, 0.034, 0.284, -0.2, 0.0095);
  both(h, () => { ear(h, [-0.016, 0.312, -0.155], [-0.034, 0.445, -0.115], 0.019, mul(t, 0.8), mul(b, 0.7), 0.007); limb(h, hF, [[0.022, 0.032], [0.02, 0.026], [0.015, 0.018], [0.012, 0.014], [0.012, 0.013], [0.012, 0.013], [0.013, 0.016]], 1, 5, [t, t, b], null); limb(h, hH, [[0.035, 0.07], [0.036, 0.066], [0.026, 0.036], [0.017, 0.022], [0.014, 0.017], [0.013, 0.015], [0.015, 0.02]], 0, 11, [t, t, b], [{ p: [0, 0.012, -0.03], rx: 0.016, ry: 0.013, top: b }, { p: [0, 0.01, -0.06], rx: 0.012, ry: 0.01, top: b }]); }, arm);
  h.loft([[0.18, 0.2, 0.018], [0.2, 0.23, 0.024], [0.215, 0.245, 0.006]].map(([y, z, r]) => ({ p: [0, y, z], rx: r, ry: r, b: 4, top: [0.08, 0.06, 0.045] as C3, bot: [0.6, 0.58, 0.54] as C3 })), 6); return h.build(); } };

export const QUAD: Record<string, Quad> = { deer: DEER, stag: { ...DEER, geo: () => DEER.geo({ m: 1 }) }, antler: { ...DEER, geo: () => DEER.geo({ m: 1, antler: 1 }) }, wolf: WOLF, dog: WOLF, fox: FOX, bear: BEAR, hare: HARE };
/** What the body is doing, already smoothed. gz graze, li lie, up rear, cr crouch, dd dead, al alert. ph gait phase, v speed. gr: ground under each foot relative to the body. */
export interface Gait { v: number; ph: number; gz: number; li: number; up: number; cr: number; dd: number; al: number; look: number; lame: number; t: number; gr: number[]; }
const TMP = new THREE.Matrix4();
export function poseQuad(a: Actor, q: Quad, g: Gait, kind: string) {
  const B = a.bones, J = q.J, H = J[0][1], run = smooth(kind === 'hare' ? 1.2 : 3.2, kind === 'hare' ? 3 : 7, g.v), mv = smooth(0.02, 0.35, g.v), tau = 6.28318, ph = g.ph; const live = 1 - g.dd, breath = Math.sin(g.t * 1.9) * 0.006 * live;
  const sl = lerp(1, 2.9, smooth(1.6, 9, g.v)) * q.stride, duty = lerp(q.duty, 0.34, run), S = Math.min(sl * duty, H * 1.15) * mv; // stance travel
  const bob = (run * 0.05 * Math.sin(ph * tau + 0.6) + (1 - run) * 0.012 * Math.sin(ph * tau * 2)) * H * mv, rock = run * 0.13 * Math.sin(ph * tau - 0.4) * mv - g.up * 0; const sit = kind === 'hare' ? 0 : 0;
  const drop = g.li * q.lieY * live + g.cr * H * 0.26 + sit; const y = J[0]; const up = g.up;
  joint(B[0], null, y, rock * 0.8 + up * 1.18, 0, 0); B[0].premultiply(TMP.makeTranslation(0, bob - drop + breath + up * H * 0.12, up * H * 0.28)); joint(B[1], B[0], J[1], -rock * 1.1 - g.gz * 0.1 + up * 0.12 + (kind === 'hare' ? 0.25 * run * Math.sin(ph * tau) : 0), 0, 0);
  const lk = g.look * (1 - g.dd), nk = lerp(0, q.neckDown, g.gz) + 0.16 * g.al - (1 - g.al) * 0.14 * (1 - g.gz) - g.li * 0.12 * (1 - g.al) + run * -0.32 + 0.05 * Math.sin(ph * tau * 2) * mv * (1 - run) - up * 1.0 - g.cr * 0.55 + g.dd * -0.35 + 0.025 * Math.sin(g.t * 0.7) * live, st = lerp(1, q.stretch, g.gz);
  joint(B[2], B[1], J[2], nk, lk * 0.55, 0, st); joint(B[3], B[2], J[3], lerp(0, q.headDown, g.gz) - nk * 0.36 * (1 - g.gz) + (g.gz > 0.5 ? 0.09 * Math.sin(g.t * 5.1) * Math.max(0, Math.sin(g.t * 0.6)) : 0) - up * 0.85, lk * 0.5, 0); unscale(B[3], J[3], st); joint(B[17], B[3], [J[3][0], J[3][1] + 0.09 * H, J[3][2]], g.dd * 0.2 - (kind === 'hare' ? (run * 1.0 + g.li * 1.25 + (1 - g.al) * 0.25) : 0) + 0.12 * Math.max(0, Math.sin(g.t * 1.3 + 2) - 0.9) * 8 * live, 0, 0);
  joint(B[4], B[0], J[4], (kind === 'wolf' || kind === 'fox' || kind === 'dog' ? -0.75 * run + 0.12 * (1 - g.al) - 0.1 * mv : kind === 'deer' || kind === 'stag' ? -1.4 * run : 0), 0.12 * Math.sin(g.t * 2.3) * live, 0);
  // feet: 0 fore left, 1 fore right, 2 hind left, 3 hind right
  const off = run > 0.5 ? (kind === 'hare' ? [0.5, 0.56, 0, 0.03] : [0.52, 0.64, 0, 0.12]) : [0.25, 0.75, 0, 0.5]; for (let i = 0; i < 4; i++) {
    const fore = i < 2, R0 = fore ? q.fore : q.hind, sx = i % 2 ? -1 : 1, R = sx < 0 ? R0.map((p) => [-p[0], p[1], p[2]]) : R0; let u = (((ph + off[i]) % 1) + 1) % 1, z = 0, l = 0, ca = 0; const lm = i === 0 ? g.lame : 0;
    if (u < duty) z = -0.5 + u / duty; else { const w = (u - duty) / (1 - duty); z = 0.5 - smooth(0, 1, w); l = Math.sin(w * Math.PI) * lerp(0.1, 0.2, run) * H * (1 - lm * 0.4); ca = (fore ? 1 : -1) * 0; ca += Math.sin(Math.min(1, w * 1.25) * Math.PI) * lerp(0.75, 1.25, run) * (fore ? 1 : 0.8); } u = duty; // forward is -z, so stance runs from -z to +z
    const F = [R[3][0], l * mv + (g.gr[i] ?? 0) + lm * 0.05 * H * mv, R[3][2] + z * S * (1 - lm * 0.35)]; ca *= mv; const pr = fore ? B[1] : B[0];
    if (g.li > 0.01) { const t = g.li * live; F[1] = lerp(F[1], 0.04 * H, t); F[2] = lerp(F[2], fore ? R[0][2] - 0.02 * H : R[0][2] - 0.3 * H, t); F[0] = lerp(F[0], R[3][0] * (fore ? 1.1 : 1.7), t); ca = lerp(ca, fore ? 1.35 : -0.9, t); }
    if (up > 0.01 && fore) { const hy = R[0][1] + H * 0.95, hz = R[0][2] + H * 0.62; F[1] = lerp(F[1], hy - H * 0.52, up); F[2] = lerp(F[2], hz - H * 0.42, up); ca = lerp(ca, 0.9, up); }
    if (g.dd > 0.5) { F[1] = 0.02 * H; F[2] = R[3][2] + (fore ? -0.22 : 0.24) * H; ca = fore ? 0.25 : -0.1; }
    leg(B, 5 + (fore ? 0 : 6) + (sx < 0 ? 3 : 0), pr, R, F, ca);
  }
}
export { nil, clamp };
