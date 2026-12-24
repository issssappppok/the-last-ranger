import { clamp, lerp, smooth } from '../core/math';
import { ITEMS, Stack } from './items';

export interface Cook { id: string; n: number; left: number; done: number; q: number; }
export interface Fire { id: number; kind: 'ground' | 'stove' | 'hearth'; x: number; y: number; z: number; owner: string; tinder: { id: string; w: number } | null; kindling: number; kw: number; fuel: number; fw: number; flame: number; ember: number; stage: 'laid' | 'match' | 'tinder' | 'kindling' | 'lit' | 'embers' | 'out'; tHeat: number; kHeat: number; fHeat: number; burn: number; match: number; wall: number; clear: boolean; cook: Cook[]; water: number; born: number; ash: number; blown: number; }
export const newFire = (id: number, kind: Fire['kind'], x: number, y: number, z: number): Fire => ({ id, kind, x, y, z, owner: 'you', tinder: null, kindling: 0, kw: 0, fuel: 0, fw: 0, flame: 0, ember: 0, stage: 'laid', tHeat: 0, kHeat: 0, fHeat: 0, burn: 0, match: 0, wall: 0, clear: false, cook: [], water: 0, born: 0, ash: 0, blown: 0 });
/** Air at the flame: metres per second after shelter, and rain that gets to it (mm/h). */
export interface FireAir { wind: number; rain: number; ground: number; }
export type FireNote = (what: 'match_out' | 'match_end' | 'tinder_lit' | 'tinder_wet' | 'tinder_out' | 'kindling_lit' | 'kindling_wet' | 'fuel_lit' | 'fuel_wet' | 'smother' | 'dead' | 'embers') => void;
export const MATCH_S = 8;
/** Below this much rain at the flame (mm/h) the ranger calls a place dry. */
export const DRY = 0.5;

/** The first minute of a fire, in real seconds. r is a 0..1 random source. */
export function lightStep(f: Fire, dt: number, air: FireAir, blow: boolean, r: () => number, say: FireNote) {
  if (f.kind !== 'ground') air = { wind: Math.min(air.wind, 1), rain: 0, ground: 0 }; const T = f.tinder ? ITEMS[f.tinder.id].tinder! : null; f.blown = Math.max(0, f.blown - dt); if (blow) f.blown = 0.5; /* two hands and a bent back keep a good deal off it */ if (f.blown > 0 && f.kind === 'ground') air = { wind: Math.max(0, air.wind - 1.6) * 0.8, rain: air.rain * 0.3, ground: air.ground };
  /* Where the game says it is dry, dry tinder never goes out by bad luck. A match may: that costs one match. */ const drops = Math.max(0, air.rain - DRY);
  if (f.stage === 'match') {
    f.match -= dt; const h = 0.012 + 0.11 * Math.pow(Math.max(0, air.wind - 1.7), 1.35) + air.rain * 0.07; if (r() < 1 - Math.exp(-h * dt)) { f.stage = 'laid'; f.match = 0; f.flame = 0; say('match_out'); return; } f.flame = 0.045;
    if (T) { const damp = f.tinder!.w; f.tHeat += dt * T.rate * clamp(1 - damp / T.limit) * lerp(1, 0.75, clamp(air.wind / 4)); if (f.tHeat >= 1) { f.stage = 'tinder'; f.burn = T.burn * (1 - 0.35 * damp); f.kHeat = 0; say('tinder_lit'); return; } } if (f.match <= 0) { f.stage = 'laid'; f.flame = 0; if (T && f.tinder!.w > T.limit * 0.62) { f.tHeat = Math.min(f.tHeat, 0.5); f.tinder!.w = Math.max(0, f.tinder!.w - 0.12); say('tinder_wet'); } else say('match_end'); }
  } else if (f.stage === 'tinder') {
    const b = f.blown > 0 ? 1.7 : 1; f.burn -= dt * (1 + 0.09 * air.wind) * (f.blown > 0 ? 1.25 : 1); f.flame = 0.09 + 0.05 * Math.min(1, f.kHeat); const h = 0.02 * Math.pow(Math.max(0, air.wind - 4.2), 1.3) + drops * 0.024; if (r() < 1 - Math.exp(-h * dt)) { f.stage = 'laid'; f.tinder = null; f.flame = 0; say('tinder_out'); return; }
    if (f.kindling > 0) { f.kHeat += dt * 0.135 * T!.heat * b * clamp(1.12 - f.kw * 1.25, 0, 1); if (f.kHeat >= 1) { f.stage = 'kindling'; f.burn = 9 + 8.5 * Math.min(f.kindling, 6); f.fHeat = 0; f.tinder = null; say('kindling_lit'); return; } } if (f.burn <= 0) { f.stage = 'laid'; f.tinder = null; f.flame = 0; say(f.kindling > 0 && f.kw > 0.45 ? 'kindling_wet' : f.kindling > 0 ? 'tinder_out' : 'smother'); }
  } else if (f.stage === 'kindling') {
    const b = f.blown > 0 ? 1.45 : 1; f.burn -= dt * (1 + 0.05 * air.wind) * (f.blown > 0 ? 1.2 : 1); f.flame = 0.2 + 0.12 * Math.min(1, f.fHeat); const h = drops * 0.01; if (r() < 1 - Math.exp(-h * dt)) { f.stage = 'laid'; f.kindling = 0; f.flame = 0; say('tinder_out'); return; }
    if (f.fuel > 0) { f.fHeat += dt * 0.062 * b * clamp(1.1 - f.fw * 1.05, 0.02, 1); f.fw = Math.max(0, f.fw - dt * 0.004); if (f.fHeat >= 1) { f.stage = 'lit'; f.kindling = 0; f.ember = 0.15; f.flame = 0.4; say('fuel_lit'); return; } } if (f.burn <= 0) { f.stage = f.fuel > 0 ? 'laid' : 'embers'; f.kindling = 0; f.flame = 0; f.ember = f.fuel > 0 ? 0 : 0.1; say(f.fuel > 0 ? 'fuel_wet' : 'embers'); }
  }
}
/** A fire that has taken, in hours. Kilograms of wood in, warmth out. */
export function burnStep(f: Fire, dt: number, air: FireAir, say: FireNote) {
  if (f.stage !== 'lit' && f.stage !== 'embers') return; const stove = f.kind !== 'ground', rain = stove ? 0 : air.rain, wind = stove ? 1 : air.wind;
  if (f.stage === 'lit') { const rate = (stove ? 0.45 : 1.5) * (0.35 + 0.65 * smooth(0, 4.5, f.fuel)) * (1 + 0.055 * wind) * (1 - 0.4 * f.fw); const b = Math.min(f.fuel, rate * dt); f.fuel -= b; f.ash += b * 0.03; f.fw = clamp(f.fw - dt * 0.5 + rain * 0.03 * dt); f.ember = clamp(f.ember + dt * 0.55 * (f.fuel > 0.3 ? 1 : 0) - rain * 0.03 * dt); const want = clamp((0.2 + 0.8 * smooth(0, 5, f.fuel)) * (1 - 0.6 * f.fw) - rain * 0.055 + 0.02 * Math.min(wind, 6)); f.flame = lerp(f.flame, want, 1 - Math.exp(-dt * 7)); if (f.fuel <= 0.02 || want < 0.07) { f.stage = 'embers'; f.flame = 0; say(want < 0.07 && f.fuel > 0.1 ? 'smother' : 'embers'); } }
  else { f.flame = 0; f.ember -= dt * (stove ? 0.07 : 0.13 + 0.02 * wind) + rain * 0.09 * dt; if (f.ember <= 0) { f.stage = 'out'; f.ember = 0; say('dead'); return; } if (f.fuel > 0 && f.ember > 0.12 && f.fw < 0.75) { f.fHeat += dt * 7 * f.ember * (1 - f.fw); if (f.fHeat > 0.6) { f.stage = 'lit'; f.fHeat = 0; } } }
  const heat = f.stage === 'lit' ? 1 : f.ember > 0.25 ? 0.5 : 0; for (const c of f.cook) { c.left -= dt * heat; }
}
/** Watts reaching a body at distance d. */
export const warmth = (f: Fire, d: number) => (f.stage === 'lit' ? 520 * (0.25 + 0.75 * f.flame) : f.stage === 'embers' ? 170 * f.ember : f.stage === 'kindling' ? 90 : f.stage === 'tinder' ? 14 : 0) * (f.kind === 'ground' ? 1 : 0.55) / (d * d * 0.55 + 0.75);
export const addFuel = (f: Fire, s: Stack) => { const kg = (ITEMS[s.id].kg || 0.1) * s.n; if (s.id === 'kindling') { if (f.stage === 'lit' || f.stage === 'embers') { f.fw = (f.fw * f.fuel + s.w * kg) / (f.fuel + kg); f.fuel += kg; if (f.stage === 'embers' && s.w < 0.6) f.fHeat += 0.3; } else { f.kw = (f.kw * f.kindling + s.w * s.n) / (f.kindling + s.n); f.kindling += s.n; } } else { f.fw = (f.fw * f.fuel + s.w * kg) / (f.fuel + kg); f.fuel += kg; } if (f.stage === 'out') f.stage = 'laid'; };
export const dryWord = (w: number) => (w < 0.16 ? 'dry' : w < 0.38 ? 'a little damp' : w < 0.62 ? 'damp' : w < 0.85 ? 'wet' : 'soaked');
