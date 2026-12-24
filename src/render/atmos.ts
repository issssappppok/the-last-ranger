import * as THREE from 'three';
import { clamp, damp, lerp, smooth, DEG } from '../core/math';
import { moonAge, moonLit, moonPos, sunPos } from '../core/cal';
import { G } from './glsl';
import { SKYU } from './sky';
import { WU } from './water';

/** What the view needs to know about the outside. Filled from the game every frame. */
export interface SkyState { t: number; cloud: number; dark: number; fog: number; haze: number; windX: number; windZ: number; wind: number; wet: number; snow: number; snowDepth: number; leaf: number; autumn: number; dry: number; frost: number; flash: number; rain: number; ice: number; halo: number; waterY: number; fire: number; river: number; stream: number; flow: number; }
export const defaultSky = (): SkyState => ({ t: 14, cloud: 0.3, dark: 0, fog: 0.12, haze: 0.3, windX: 1, windZ: 0.2, wind: 3, wet: 0, snow: 0, snowDepth: 0, leaf: 1, autumn: 0, dry: 0, frost: 0, flash: 0, rain: 0, ice: 0, halo: 0, waterY: 0, fire: 0, river: 0.55, stream: 0.3, flow: 1 });

type K = [number, number[], number[], number[], number[]]; // elevation, zenith, horizon, sun, glow
const KEYS: K[] = [
  [-18, [0.0011, 0.0016, 0.0036], [0.0018, 0.0024, 0.0045], [0, 0, 0], [0, 0, 0]],
  [-12, [0.0036, 0.006, 0.0155], [0.011, 0.0135, 0.026], [0, 0, 0], [0.010, 0.006, 0.006]],
  [-6, [0.0145, 0.033, 0.076], [0.072, 0.082, 0.118], [0, 0, 0], [0.16, 0.07, 0.035]],
  [-2, [0.035, 0.077, 0.162], [0.238, 0.196, 0.196], [0.1, 0.03, 0.01], [0.5, 0.2, 0.08]],
  [1.5, [0.062, 0.115, 0.27], [0.47, 0.34, 0.28], [1.1, 0.42, 0.15], [0.85, 0.4, 0.16]],
  [7, [0.095, 0.165, 0.32], [0.55, 0.5, 0.46], [2.35, 1.42, 0.8], [0.66, 0.42, 0.24]],
  [18, [0.115, 0.2, 0.375], [0.5, 0.55, 0.6], [3.1, 2.5, 1.85], [0.4, 0.33, 0.25]],
  [40, [0.12, 0.215, 0.42], [0.44, 0.54, 0.65], [3.4, 3.05, 2.55], [0.3, 0.28, 0.25]],
];
function key(el: number): K { if (el <= KEYS[0][0]) return KEYS[0]; for (let i = 1; i < KEYS.length; i++) if (el < KEYS[i][0]) { const a = KEYS[i - 1], b = KEYS[i], t = (el - a[0]) / (b[0] - a[0]); const m = (p: number[], q: number[]) => p.map((v, k) => lerp(v, q[k], t)); return [el, m(a[1], b[1]), m(a[2], b[2]), m(a[3], b[3]), m(a[4], b[4])]; } return KEYS[KEYS.length - 1]; }
const dirOf = (el: number, az: number, o: THREE.Vector3) => o.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

export class Atmos {
  expo = 1; /** set by the hand on the camera, for photographs */ bias = 1; lum = 1; /** 0 day .. 1 night */ night = 0; keyIsMoon = false; keyLevel = 1; sunEl = 0; adapted = 1; cx = 0; cz = 0; time = 0;
  apply(s: SkyState, dt: number, local: number, inside: number, blend = false, canopy = 0) {
    const sp = sunPos(s.t), mp = moonPos(s.t), el = sp.el / DEG, k = key(el), lit = moonLit(s.t); this.sunEl = el;
    const oc = smooth(0.42, 0.98, s.cloud), sun = new THREE.Vector3(), moon = new THREE.Vector3(); dirOf(sp.el, sp.az, sun); dirOf(mp.el, mp.az, moon); G.uSunDir.value.copy(sun); G.uMoonDir.value.copy(moon);
    const moonUp = smooth(-0.02, 0.16, Math.sin(mp.el)) * lit, moonKey = 0.062 * moonUp * (1 - oc * 0.93), sunKey = el > -1.6 ? 1 : 0;
    this.keyIsMoon = !sunKey; const dir = G.uKeyDir.value as THREE.Vector3, col = G.uKeyCol.value as THREE.Vector3;
    if (sunKey) { dir.copy(sun); if (dir.y < 0.035) { dir.y = 0.035; dir.normalize(); } col.fromArray(k[3]).multiplyScalar((1 - oc * 0.955) * smooth(-1.6, 1, el)); }
    else { dir.copy(moon); if (dir.y < 0.05) { dir.y = 0.05; dir.normalize(); } col.set(0.56, 0.7, 1).multiplyScalar(moonKey * smooth(-1.6, -7, el)); }
    const zen = k[1].slice(), hor = k[2].slice(), nightSky = smooth(-4, -14, el) * moonUp * 0.0075 * (1 - 0.5 * oc);
    for (let i = 0; i < 3; i++) { zen[i] += nightSky * [0.55, 0.75, 1.15][i]; hor[i] += nightSky * [0.8, 0.95, 1.2][i]; }
    // overcast: colour drains, brightness evens out
    const L = (zen[0] * 0.25 + zen[1] * 0.6 + zen[2] * 0.15) * 0.75 + (hor[0] * 0.25 + hor[1] * 0.6 + hor[2] * 0.15) * 0.5, g = L * (1 - 0.62 * s.dark); const tint = el > -4 ? [0.88, 0.96, 1.06] : [0.8, 0.95, 1.2], a = oc * 0.92;
    for (let i = 0; i < 3; i++) { zen[i] = lerp(zen[i], g * tint[i] * 0.88, a); hor[i] = lerp(hor[i], g * tint[i] * 1.12, a); }
    const gl = k[4].map((v) => v * (1 - oc * 0.9)); if (s.fire > 0) { hor[0] += 0.2 * s.fire; hor[1] += 0.07 * s.fire; gl[0] += 0.1 * s.fire; }
    G.uZen.value.fromArray(zen); G.uHor.value.fromArray(hor); G.uGlow.value.fromArray(gl);
    const up = G.uAmbUp.value as THREE.Vector3, dn = G.uAmbDn.value as THREE.Vector3; up.set(zen[0] * 1.05 + hor[0] * 0.42, zen[1] * 1.05 + hor[1] * 0.42, zen[2] * 0.98 + hor[2] * 0.42);
    const b = 0.30 + 0.5 * s.snow; dn.set((up.x * b + col.x * Math.max(dir.y, 0) * 0.11) * 0.95, (up.y * b + col.y * Math.max(dir.y, 0) * 0.105) * 0.9, (up.z * b + col.z * Math.max(dir.y, 0) * 0.085) * 0.8); if (s.snow > 0) dn.addScalar((up.x + up.y) * 0.06 * s.snow);
    this.lum = up.x * 0.25 + up.y * 0.6 + up.z * 0.15 + (col.x * 0.3 + col.y * 0.6 + col.z * 0.1) * 0.35 * Math.max(dir.y, 0.1); this.lum *= 1 + 2.3 * s.snow; this.night = smooth(-1, -9, el); this.keyLevel = (col.x + col.y + col.z) / 3;
    // fog
    const f = clamp(s.fog), dens = 0.00042 + 0.0011 * s.haze + 0.0024 * f + 0.034 * f * f * f + 0.0024 * s.rain; const fc = G.uFogCol.value as THREE.Vector3; fc.set(lerp(hor[0], zen[0], 0.28), lerp(hor[1], zen[1], 0.28), lerp(hor[2], zen[2], 0.28)).multiplyScalar(lerp(0.92, 0.78, oc) * (1 - 0.2 * f)); if (s.fire > 0) fc.lerp(new THREE.Vector3(0.34, 0.22, 0.14).multiplyScalar(0.25 + 0.75 * (1 - this.night)), 0.6 * s.fire);
    // a high sun dries the air: at noon on a clear day one sees every tree on the far ridge
    const crisp = 0.62 * smooth(16, 42, el) * (1 - smooth(0.12, 0.4, f)) * (1 - s.rain) * (1 - s.fire); G.uFog.value.set(dens * (1 - crisp), lerp(46, 20, f), s.waterY, 250); 
    G.uWind.value.set(s.windX, s.windZ, s.wind, 0); G.uEnv.value.set(s.snow, s.wet, s.leaf, s.autumn); G.uEnv2.value.set(s.snowDepth, s.frost, s.flash * lerp(1, 0.35, 1 - this.night) * Math.min(1, 0.62 / this.expo), G.uEnv2.value.w); /* eyes used to the dark make it brighter, but never white */ G.uWaterY.value = s.waterY; G.uLakeIce.value = s.ice; WU.uRain.value = s.rain;
    this.cx += s.windX * dt * (0.0011 + s.wind * 0.00035); this.cz += s.windZ * dt * (0.0011 + s.wind * 0.00035);
    SKYU.uCloud.value.set(s.cloud, s.dark, -this.cx, -this.cz); SKYU.uStars.value = smooth(-5, -13, el); SKYU.uMoonAge.value = moonAge(s.t); SKYU.uMoonA.value = smooth(-0.03, 0.03, mp.el) * lerp(0.4, 1, this.night) * (1 - oc * 0.8); SKYU.uHalo.value = s.halo;
    const cc = SKYU.uCloudCol.value as THREE.Vector3, cd = SKYU.uCloudDk.value as THREE.Vector3; cc.set(hor[0] * 0.95 + col.x * 0.2, hor[1] * 0.95 + col.y * 0.2, hor[2] * 0.95 + col.z * 0.2).multiplyScalar(1 - 0.45 * s.dark); cd.set(lerp(zen[0], hor[0], 0.6), lerp(zen[1], hor[1], 0.6), lerp(zen[2], hor[2], 0.6)).multiplyScalar(lerp(0.95, 0.42, s.dark));
    // eyes: quick to be dazzled, slow to learn the dark
    const seen = this.lum * lerp(1, 0.16, inside) * (1 - 0.62 * canopy) + local * 0.55 + s.flash * 0.02; const target = clamp(0.7 / Math.pow(seen + 0.0042, 0.62), 0.5, 7.2);
    if (blend) this.expo = damp(this.expo, target, target > this.expo ? 0.055 : 1.6, dt); else this.expo = target; this.adapted = clamp((this.expo - 2) / 5);
  }
}
