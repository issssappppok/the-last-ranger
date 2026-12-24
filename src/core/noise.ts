import { hashInt } from './rng';
/** Gradient noise, 2D and 3D, about [-1, 1], with a per-instance permutation. */
export class Noise {
  p = new Uint8Array(512);
  constructor(seed: number) {
    const a = new Uint8Array(256); for (let i = 0; i < 256; i++) a[i] = i;
    let s = hashInt(seed | 0) || 1;
    for (let i = 255; i > 0; i--) { s = Math.imul(s, 1664525) + 1013904223 >>> 0; const j = (s >>> 8) % (i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255];
  }
  n2(x: number, y: number): number {
    const p = this.p, xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const g = (h: number, dx: number, dy: number) => { switch (h & 7) { case 0: return dx + dy; case 1: return dx - dy; case 2: return -dx + dy; case 3: return -dx - dy; case 4: return dx * 1.414; case 5: return -dx * 1.414; case 6: return dy * 1.414; default: return -dy * 1.414; } };
    const A = p[X] + Y, B = p[X + 1] + Y;
    const a = g(p[A], xf, yf), b = g(p[B], xf - 1, yf), c = g(p[A + 1], xf, yf - 1), d = g(p[B + 1], xf - 1, yf - 1);
    const e = a + (b - a) * u, f = c + (d - c) * u;
    return e + (f - e) * v;
  }
  n3(x: number, y: number, z: number): number {
    const p = this.p, xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi, X = xi & 255, Y = yi & 255, Z = zi & 255;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const g = (h: number, a: number, b: number, c: number) => { h &= 15; const m = h < 8 ? a : b, n = h < 4 ? b : h === 12 || h === 14 ? a : c; return ((h & 1) ? -m : m) + ((h & 2) ? -n : n); };
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(l(l(g(p[AA], xf, yf, zf), g(p[BA], xf - 1, yf, zf), u), l(g(p[AB], xf, yf - 1, zf), g(p[BB], xf - 1, yf - 1, zf), u), v),
      l(l(g(p[AA + 1], xf, yf, zf - 1), g(p[BA + 1], xf - 1, yf, zf - 1), u), l(g(p[AB + 1], xf, yf - 1, zf - 1), g(p[BB + 1], xf - 1, yf - 1, zf - 1), u), v), w);
  }
  fbm(x: number, y: number, oct: number, gain = 0.5, lac = 2.03): number {
    let a = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * this.n2(x, y); n += a; a *= gain; x = x * lac + 17.3; y = y * lac - 9.1; }
    return s / n;
  }
  ridged(x: number, y: number, oct: number, gain = 0.5): number {
    let a = 1, s = 0, n = 0, prev = 1;
    for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(this.n2(x, y)); v *= v; s += a * v * prev; prev = v; n += a; a *= gain; x = x * 2.07 + 5.7; y = y * 2.07 + 1.3; }
    return s / n;
  }
}
