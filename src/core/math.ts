export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
export const approach = (cur: number, target: number, step: number) => (cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step));
export const dist2 = (ax: number, az: number, bx: number, bz: number) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
export const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
/** Wraps an angle to (-PI, PI]. */
export const wrapPi = (a: number) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a <= -Math.PI) a += TAU; return a; };
export const angLerp = (a: number, b: number, t: number) => a + wrapPi(b - a) * t;
export const angTurn = (a: number, b: number, step: number) => { const d = wrapPi(b - a); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; };
/** Yaw (0 = north, -z; positive = left/west) that looks from a to b. */
export const yawTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bx - ax), -(bz - az));
export const heading = (yaw: number) => ((-yaw / DEG) % 360 + 360) % 360;
const PTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassName = (deg: number) => PTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export const PT_LONG: Record<string, string> = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
export const dirName = (ax: number, az: number, bx: number, bz: number) => compassName(heading(yawTo(ax, az, bx, bz)));

/** Distance from p to segment ab, with the parameter along it. */
/** Length of a 2D vector; many times faster than Math.hypot in the hot loops. */
export const hyp = (a: number, b: number) => Math.sqrt(a * a + b * b);
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2) : 0;
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}
/** Uniform Catmull-Rom through points of any width; returns dense samples about `step` apart in xz. */
export function spline(pts: number[][], step: number): number[][] {
  const out: number[][] = [];
  const n = pts.length, w = pts[0].length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const k = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t, r: number[] = [];
      for (let c = 0; c < w; c++) r.push(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3));
      out.push(r);
    }
  }
  out.push(pts[n - 1].slice());
  return out;
}
export const fmt = (x: number, d = 0) => x.toFixed(d);
/** How bright a stroke of lightning is, t seconds after it: a flare and a weaker one behind it. No flicker: that can harm people. */
export const strokeAt = (t: number) => (t < 0 || t > 0.9 ? 0 : Math.max(smooth(0, 0.03, t) * Math.exp(-t * 9), 0.5 * smooth(0.22, 0.27, t) * Math.exp(-Math.max(0, t - 0.25) * 7)));
