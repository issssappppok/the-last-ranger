import { DEG, clamp, lerp, smooth, wrapPi } from '../core/math';
import { YEAR_DAYS, sunPos, sunTimes } from '../core/cal';
import { Rng } from '../core/rng';

/** The whole year of weather is rolled from the seed before the first morning, so that signs can be honest. */
export type Kind = 'fair' | 'hot' | 'cloudy' | 'drizzle' | 'rain' | 'storm' | 'dryst' | 'gale' | 'fog' | 'snow' | 'blizzard' | 'frost';
interface Seg { t0: number; t1: number; k: Kind; wind?: number; dir?: number; temp?: number; rain?: number; }
const DUR: Record<Kind, [number, number]> = { fair: [8, 22], hot: [16, 34], cloudy: [5, 13], drizzle: [4, 9], rain: [4, 10], storm: [2, 4], dryst: [2, 3], gale: [6, 11], fog: [8, 15], snow: [5, 12], blizzard: [8, 13], frost: [12, 28] };
//                     cloud  precip  wind  dT   fog  press
const P: Record<Kind, [number, number, number, number, number, number]> = {
  fair: [0.18, 0, 2.6, 0.6, 0.02, 1022], hot: [0.06, 0, 1.8, 4.2, 0, 1024], cloudy: [0.72, 0, 3.6, -0.3, 0.05, 1012], drizzle: [0.93, 0.5, 3.0, -1, 0.3, 1006], rain: [0.98, 2.3, 5.4, -1.8, 0.14, 1000], storm: [1, 6.5, 10.5, -3.2, 0.06, 996],
  dryst: [0.9, 0.05, 9, 1.2, 0, 1000], gale: [0.96, 3.2, 13.5, -1.6, 0.05, 990], fog: [0.55, 0, 0.9, -0.6, 0.95, 1019], snow: [0.98, 1.3, 3.6, -1.6, 0.24, 1002], blizzard: [1, 2.8, 14.5, -4.5, 0.42, 988], frost: [0.05, 0, 1.0, -4.8, 0.03, 1030],
};
const MIX: [Kind, number][][] = [
  [['fair', 5], ['cloudy', 4], ['drizzle', 2], ['rain', 2], ['snow', 1]], [['fair', 6], ['cloudy', 3], ['rain', 3], ['storm', 1], ['fog', 1]], [['fair', 7], ['cloudy', 2], ['rain', 2], ['storm', 1]], [['hot', 9], ['cloudy', 1]], [['hot', 4], ['fair', 3], ['cloudy', 3], ['rain', 2]],
  [['fair', 5], ['cloudy', 3], ['rain', 3], ['gale', 1], ['fog', 1]], [['fog', 6], ['cloudy', 3], ['drizzle', 2], ['fair', 1]], [['cloudy', 4], ['snow', 3], ['frost', 2], ['fog', 1]], [['frost', 5], ['cloudy', 3], ['snow', 3]], [['frost', 6], ['snow', 3], ['cloudy', 2], ['blizzard', 1]], [['frost', 3], ['snow', 4], ['cloudy', 3], ['blizzard', 1]], [['cloudy', 4], ['fair', 4], ['rain', 2], ['snow', 2]],
];
const D = (day: number, h: number) => day * 24 + h;
/** Fixed appointments of the year. Everything between them is left to the seed. */
const ANCHORS: Seg[] = [
  { t0: D(0, 0), t1: D(0, 18), k: 'fair', wind: 3 }, { t0: D(0, 18), t1: D(1, 6), k: 'frost', wind: 1, temp: 2.5 }, { t0: D(1, 9), t1: D(1, 17), k: 'drizzle' }, { t0: D(1, 21), t1: D(2, 15), k: 'fair', wind: 2.4 },
  { t0: D(2, 15), t1: D(2, 19.5), k: 'cloudy', wind: 9, dir: 350 }, { t0: D(2, 19.5), t1: D(3, 9), k: 'snow', wind: 9.5, dir: 350, temp: -4.4, rain: 1.6 }, { t0: D(3, 9), t1: D(3, 20), k: 'snow', wind: 4, temp: -2.5, rain: 0.35 }, { t0: D(4, 1), t1: D(4, 9), k: 'rain', temp: 1.5 }, { t0: D(5, 8), t1: D(6, 15), k: 'fair' },
  { t0: D(6, 15), t1: D(6, 18), k: 'cloudy', wind: 7, dir: 190 }, { t0: D(6, 18), t1: D(7, 2), k: 'storm', wind: 11, dir: 205, temp: -2 }, { t0: D(7, 2), t1: D(7, 13), k: 'rain', rain: 2.2 }, { t0: D(9, 6), t1: D(10, 14), k: 'fair' },
  { t0: D(15, 0), t1: D(17, 12), k: 'hot' }, { t0: D(18, 0), t1: D(20, 18), k: 'hot' }, { t0: D(21, 0), t1: D(22, 18), k: 'hot', wind: 2.4 }, { t0: D(22, 18), t1: D(23, 2), k: 'dryst', wind: 8.5, dir: 262 }, { t0: D(23, 2), t1: D(24, 5), k: 'fair', wind: 6.4, dir: 335, temp: 3 }, { t0: D(24, 5), t1: D(24, 16), k: 'rain' },
  { t0: D(27, 6), t1: D(28, 10), k: 'fair' }, { t0: D(28, 15), t1: D(29, 4), k: 'gale', dir: 355, temp: -3 }, { t0: D(30, 2), t1: D(30, 13), k: 'fog' }, { t0: D(31, 0), t1: D(31, 12), k: 'fog' }, { t0: D(32, 15), t1: D(33, 4), k: 'fair', wind: 1.4 }, { t0: D(33, 5), t1: D(34, 11), k: 'fog' },
  { t0: D(36, 8), t1: D(37, 15), k: 'cloudy', temp: 1 }, { t0: D(37, 16), t1: D(38, 8), k: 'blizzard', dir: 5 }, { t0: D(39, 12), t1: D(43, 6), k: 'frost', temp: -4.5 }, { t0: D(43, 14), t1: D(44, 2), k: 'snow' }, { t0: D(46, 0), t1: D(47, 20), k: 'frost', temp: -4 }, { t0: D(49, 0), t1: D(49, 20), k: 'frost' },
  { t0: D(51, 10), t1: D(52, 20), k: 'blizzard', dir: 20 }, { t0: D(54, 0), t1: D(54, 18), k: 'frost' }, { t0: D(56, 10), t1: D(57, 6), k: 'rain', temp: 3.5 }, { t0: D(59, 0), t1: D(60, 24), k: 'fair', wind: 2.6, temp: 1 },
];
const MEAN = [3.6, 9, 14, 17, 16, 10.5, 5.5, 0.4, -4.5, -8.6, -6, 0.6];           // middle of each month
const STAGE = [[0, 0.72], [2, 0.75], [4, 1.05], [6, 1.45], [7.2, 1.95], [8.5, 1.35], [11, 0.85], [15, 0.5], [19, 0.26], [23, 0.2], [26, 0.42], [28.4, 0.75], [28.9, 1.6], [30, 1.1], [34, 0.75], [40, 0.6], [46, 0.42], [54, 0.45], [58, 0.9], [61, 1.0]];
const curve = (c: number[][], x: number) => { for (let i = 1; i < c.length; i++) if (x <= c[i][0]) return lerp(c[i - 1][1], c[i][1], clamp((x - c[i - 1][0]) / (c[i][0] - c[i - 1][0]))); return c[c.length - 1][1]; };
export const HOURS = (YEAR_DAYS + 2) * 24;
export interface Wx { temp: number; wind: number; dirx: number; dirz: number; from: number; cloud: number; rain: number; fog: number; press: number; trend: number; sign: number; snow: number; wet: number; dry: number; ice: number; stage: number; leaf: number; autumn: number; green: number; die: number; frost: number; kind: Kind; snowing: boolean; }
export interface Strike { t: number; x: number; z: number; ground: boolean; }

export class Weather {
  segs: Seg[] = []; f: Record<string, Float32Array> = {}; kind: Kind[] = []; strikes: Strike[] = [];
  constructor(public seed: number) {
    const r = new Rng('weather' + seed); let t = 0; const fixed = [...ANCHORS].sort((a, b) => a.t0 - b.t0);
    const roll = (at: number): Kind => { if (at >= D(14, 12) && at < D(23, 0)) return r.chance(0.8) ? 'hot' : 'cloudy'; const m = MIX[Math.floor(at / 120) % 12]; let s = 0; for (const [, w] of m) s += w; let q = r.next() * s; for (const [k, w] of m) { q -= w; if (q <= 0) return k; } return m[0][0]; };
    for (const a of [...fixed, { t0: HOURS, t1: HOURS, k: 'fair' as Kind }]) { let prev: Kind | null = null, guard = 0; while (t < a.t0 - 0.5 && guard++ < 50) { let k = roll(t); if (k === prev) k = roll(t); const [d0, d1] = DUR[k], e = Math.min(a.t0, t + r.range(d0, d1)); this.segs.push({ t0: t, t1: a.t0 - e < 3 ? a.t0 : e, k }); t = this.segs[this.segs.length - 1].t1; prev = k; } if (a.t0 < HOURS) { this.segs.push(a); t = a.t1; } }
    const names = ['temp', 'wind', 'dx', 'dz', 'cloud', 'rain', 'fog', 'press', 'sign', 'snow', 'wet', 'dry', 'ice', 'stage', 'leaf', 'autumn', 'green', 'die', 'frost', 'cumRain', 'cumSnow', 'cumHeat']; for (const n of names) this.f[n] = new Float32Array(HOURS + 1); const f = this.f; let ar = 0, wa = 0, da = 0; let si = 0;
    const raw = (h: number) => { while (si < this.segs.length - 1 && this.segs[si].t1 <= h) si++; return this.segs[si]; };
    for (let h = 0; h <= HOURS; h++) {
      const s = raw(h), p = P[s.k], day = h / 24, mi = day / 5 - 0.5, m0 = Math.floor(mi), mean = lerp(MEAN[(m0 + 12) % 12], MEAN[(m0 + 13) % 12], mi - m0), sm = r.gauss(); ar = ar * 0.93 + sm * 0.28; wa = wa * 0.8 + r.gauss() * 0.3; da = da * 0.96 + r.gauss() * 4;
      const st = sunTimes(h), hd = h % 24, amp = (3.0 + 4.0 * (1 - p[0])) * (1 + 0.2 * Math.cos((day - 15) / 60 * 6.283)); const di = hd < st.rise ? -0.75 - 0.25 * (hd / st.rise) : hd < 15 ? lerp(-1, 1, smooth(st.rise, 15, hd)) : lerp(1, -0.75, smooth(15, 26, hd)); const anchored = s.temp !== undefined;
      f.temp[h] = mean + di * amp * 0.5 + (s.temp ?? p[3]) + ar * (anchored ? 0.4 : 1); f.wind[h] = Math.max(0.2, (s.wind ?? p[2]) * (1 + 0.32 * clamp(wa, -1, 1)) * (s.k === 'fair' || s.k === 'hot' ? 0.75 + 0.5 * smooth(st.rise, 14, hd) * smooth(st.set + 1, 16, hd) : 1));
      const base = s.dir ?? (s.k === 'rain' || s.k === 'drizzle' ? 200 : s.k === 'storm' ? 215 : s.k === 'gale' ? 320 : s.k === 'snow' ? 30 : s.k === 'blizzard' ? 10 : s.k === 'frost' ? 45 : 285), dir = (base + (s.dir === undefined ? da : da * 0.3)) * DEG; f.dx[h] = -Math.sin(dir); f.dz[h] = Math.cos(dir); // blowing towards
      f.cloud[h] = clamp(p[0] + 0.1 * r.gauss()); f.rain[h] = p[1] ? Math.max(0, (s.rain ?? p[1]) * (0.75 + 0.5 * r.next())) : 0; const morn = smooth(3, 6, hd) * smooth(10.5, 7.5, hd), m = Math.floor(day / 5); f.fog[h] = clamp(p[4] + (p[0] < 0.5 ? morn * [0.25, 0.3, 0.2, 0.08, 0.2, 0.42, 0.5, 0.35, 0.12, 0.08, 0.1, 0.25][m % 12] : 0)); f.press[h] = p[5] + ar * 2; this.kind[h] = s.k;
    }
    // On a July evening or two the heat piles up over the ridge: wind, dry lightning, then one short shower. It has its own dice, so that the rest of the year stays as it was drawn.
    const hr = new Rng('heat' + seed), heat = new Set<number>(), hot: Strike[] = []; for (const d of hr.chance(0.4) ? [hr.pick([17, 18]), 20] : [hr.pick([17, 18])]) {
      const h0 = D(d, hr.chance(0.5) ? 18 : 19), a = (262 + hr.range(-14, 14)) * DEG; for (let h = h0 - 1; h <= h0 + 4; h++) { const k = [0.6, 1, 1, 1, 0.9, 0.5][h - h0 + 1]; f.cloud[h] = Math.max(f.cloud[h], 0.92 * k); f.wind[h] = lerp(f.wind[h], 7.5, k); f.dx[h] = -Math.sin(a); f.dz[h] = Math.cos(a); f.press[h] -= 9 * k; f.rain[h] = 0; if (h === h0 + 3) { this.kind[h] = 'rain'; f.rain[h] = 1.0; f.temp[h] -= 3; } else if (h >= h0 && h < h0 + 3) { this.kind[h] = 'dryst'; heat.add(h); for (let i = 0; i < 8; i++) { const ridge = hr.chance(0.7); hot.push({ t: h + hr.next(), x: ridge ? hr.range(-420, 380) : hr.range(-1500, 1500), z: ridge ? hr.range(-960, -640) : hr.range(-1500, 1500), ground: ridge && hr.chance(0.5) }); } } }
    }
    const blur = (a: Float32Array, w: number) => { const o = a.slice(); for (let i = 0; i <= HOURS; i++) { let s = 0, n = 0; for (let k = -w; k <= w; k++) if (i + k >= 0 && i + k <= HOURS) { s += o[i + k]; n++; } a[i] = s / n; } };
    blur(f.temp, 1); blur(f.cloud, 1); blur(f.fog, 1); blur(f.dx, 2); blur(f.dz, 2); blur(f.wind, 1); blur(f.press, 4); { const o = f.press.slice(); for (let i = 0; i <= HOURS; i++) f.press[i] = o[Math.min(HOURS, i + 4)]; } // the glass moves first
    for (let i = 0; i <= HOURS; i++) { let s = 0; for (let k = 3; k <= 10; k++) if (i + k <= HOURS) s = Math.max(s, clamp(f.rain[i + k] / 1.2) * smooth(11, 6, k)); f.sign[i] = f.rain[i] > 0.1 ? 0 : s; }
    let snow = 0.0, wet = 0.35, dry = 0.1, ice = 0, melt = 0, cr = 0, cs = 0, ch = 0;
    for (let h = 0; h <= HOURS; h++) {
      const T = f.temp[h], R = f.rain[h], day = h / 24, v = f.wind[h], sun = Math.max(0, Math.sin(sunPos(h).el)) * (1 - 0.8 * f.cloud[h]); const s = T < 0.9; if (R && s) snow += R * 0.005; const mm = T > 0 ? Math.min(snow, (T * (0.0019 + 0.0016 * smooth(54, 58, day)) + sun * (0.0016 + 0.005 * smooth(53, 58, day)) + (s ? 0 : R * 0.003))) : 0; snow -= mm; snow *= 1 - 0.0006 - 0.006 * Math.max(0, snow - 0.42); melt = lerp(melt, mm * 60, 0.05); if (!R) snow = Math.max(0, snow - 0.00015);
      wet = clamp(wet + (R && !s ? R * 0.3 : 0) + mm * 14 - (0.02 + 0.035 * clamp(T / 14) + 0.012 * Math.min(v, 6) / 3 + 0.075 * sun)); dry = clamp(dry + (R > 0.2 ? -R * 0.055 : 0.0011 + 0.0042 * clamp((T - 8) / 14) * (1 - f.cloud[h] * 0.6)) - (snow > 0.02 ? 0.05 : 0));
      ice = Math.max(0, ice + (T < -0.4 ? -T * 0.075 / (1.4 + ice * 0.55) : -T * 0.11 - R * 0.05)); const lo = day > 42.6 && day < 57 ? lerp(8.5, 24, smooth(42.6, 48, day)) * smooth(57.6, 56.4, day) : 0, hi = day < 39.4 ? 0 : day < 42.6 ? lerp(0, 9, smooth(39.4, 42.6, day)) : day > 58.6 ? 0 : 60; ice = clamp(ice, lo, hi);
      cr += s ? 0 : R; cs += s ? R * 0.005 : 0; ch += Math.max(0, T) + sun * 6 + v * 0.35; f.cumRain[h] = cr; f.cumSnow[h] = cs; f.cumHeat[h] = ch;
      f.snow[h] = snow; f.wet[h] = snow > 0.01 && s ? Math.min(wet, 0.3) : wet; f.dry[h] = dry; f.ice[h] = ice; f.stage[h] = curve(STAGE, day) + clamp((R && !s ? R * 0.03 : 0) + (wet - 0.4) * 0.12, -0.05, 0.25) + melt * 0.1;
      f.leaf[h] = smooth(3.2, 9.5, day) * smooth(39, 33.4, day); f.autumn[h] = smooth(26, 32.5, day) * (day < 45 ? 1 : 0); f.green[h] = 0.12 + 0.88 * smooth(1, 10, day); f.die[h] = Math.max(smooth(6, 0, day), smooth(33, 41, day)); f.frost[h] = clamp((0.5 - T) / 3) * clamp(1.25 - f.cloud[h]) * clamp(1.2 - v / 6);
    }
    for (let h = 0; h < HOURS; h++) { const k = this.kind[h]; if ((k !== 'storm' && k !== 'dryst') || heat.has(h)) continue; const n = k === 'storm' ? 7 : 10; for (let i = 0; i < n; i++) { const ridge = r.chance(0.55); this.strikes.push({ t: h + r.next(), x: ridge ? r.range(-420, 380) : r.range(-1500, 1500), z: ridge ? r.range(-960, -640) : r.range(-1500, 1500), ground: r.chance(0.4) && k === 'storm' /* the two that come down in August are placed by hand */ }); } } this.strikes.push(...hot); this.strikes.sort((a, b) => a.t - b.t);
  }
  g(n: string, t: number): number { const a = this.f[n], x = clamp(t, 0, HOURS - 0.001), i = Math.floor(x), k = x - i; return a[i] + (a[i + 1] - a[i]) * k; }
  at(t: number): Wx {
    const g = (n: string) => this.g(n, t); let dx = g('dx'), dz = g('dz'); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const temp = g('temp'), rain = g('rain');
    return { temp, wind: g('wind'), dirx: dx, dirz: dz, from: ((Math.atan2(-dx, dz) / DEG) + 360) % 360, cloud: g('cloud'), rain: rain < 0.03 ? 0 : rain, fog: g('fog'), press: g('press'), trend: g('press') - this.g('press', t - 3), sign: g('sign'), snow: g('snow'), wet: g('wet'), dry: g('dry'), ice: g('ice'), stage: g('stage'), leaf: g('leaf'), autumn: g('autumn'), green: g('green'), die: g('die'), frost: g('frost'), kind: this.kind[Math.floor(clamp(t, 0, HOURS))], snowing: rain > 0.03 && temp < 0.9 };
  }
  /** Rain (mm) or snow (m) that fell between two times. */
  fell(t0: number, t1: number) { return { rain: this.g('cumRain', t1) - this.g('cumRain', t0), snow: this.g('cumSnow', t1) - this.g('cumSnow', t0), heat: this.g('cumHeat', t1) - this.g('cumHeat', t0) }; }
  /** Strikes in a time window. */
  strikesIn(t0: number, t1: number) { let a = 0, b = this.strikes.length; while (a < b) { const m = (a + b) >> 1; if (this.strikes[m].t < t0) a = m + 1; else b = m; } const o: Strike[] = []; while (a < this.strikes.length && this.strikes[a].t < t1) o.push(this.strikes[a++]); return o; }
}
export { wrapPi };
