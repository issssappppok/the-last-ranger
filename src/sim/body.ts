import { approach, clamp, lerp, smooth } from '../core/math';
import { ITEMS, Wear } from './items';

export interface Env { air: number; wind: number; rain: number; snowing: boolean; sun: number; radiant: number; indoor: number; wade: number; bed: number; }
export type Doing = 'sleep' | 'rest' | 'stand' | 'walk' | 'run' | 'work';
export interface Act { do: Doing; load: number; grade: number; }
export type InjuryId = 'sprain' | 'cut' | 'infection' | 'gut' | 'poison' | 'frostnip';
export interface Injury { id: InjuryId; sev: number; t: number; part: string; cause: string; clean: boolean; dressed: boolean; splint: boolean; extra: number; seen: boolean; }
export interface Tune { cold: number; hunger: number; thirst: number; fatigue: number; injury: number; }
export const MODES: Record<string, Tune> = { story: { cold: 0.5, hunger: 0.5, thirst: 0.5, fatigue: 0.6, injury: 0.4 }, ranger: { cold: 1, hunger: 1, thirst: 1, fatigue: 1, injury: 1 }, unforgiving: { cold: 1.22, hunger: 1.2, thirst: 1.15, fatigue: 1.15, injury: 1.35 } };
const MET: Record<Doing, number> = { sleep: 78, rest: 98, stand: 118, walk: 235, run: 540, work: 370 };
const DAYK = 2400;

/** A person, in watts and hours. Everything the player feels is read from here. */
export class Body {
  core = 36.9; skin = 33; outer = 0; inner = 0; feet = 0; food = 0.75; reserve = 1; water = 0.9; rest = 0.95; stamina = 1; blood = 1; fever = 0; numb = 0; inj: Injury[] = []; dead: string | null = null; tune: Tune = { ...MODES.ranger };
  worn: Record<string, string | null> = { coat: 'coat', over: null, hat: null, hands: 'gloves', feet: null }; shiver = 0; heat = 0; caffeine = 0; painkill = 0; log: (tag: string, text: string) => void = () => {}; coldSince = -1; clock = 0; wetHow = 'rain'; stage = 0; dry = 0; lean = 0; drank = 0; ate = 0; /** the last thing I ate, however small */ bite = -99; warmDrink = 0;
  wear(): { clo: number; wind: number; rain: number } { let clo = 0.95, open = 1, dry = 1; for (const k in this.worn) { const id = this.worn[k], w: Wear | undefined = id ? ITEMS[id]?.wear : undefined; if (!w) continue; clo += w.clo; open *= 1 - w.wind; dry *= 1 - w.rain; } return { clo, wind: 1 - open, rain: 1 - dry }; }
  has(id: InjuryId) { return this.inj.find((i) => i.id === id) ?? null; }
  hurt(id: InjuryId, sev: number, part: string, cause: string): Injury { const s = clamp(sev * (0.6 + 0.4 * this.tune.injury)); const o = this.has(id); if (o && id !== 'cut') { o.sev = Math.min(1, Math.max(o.sev, s) + 0.15 * s); o.splint = false; o.cause = cause; return o; } const i: Injury = { id, sev: s, t: this.clock, part, cause, clean: false, dressed: false, splint: false, extra: 0, seen: false }; this.inj.push(i); this.log('wound', cause); return i; }
  /** Hours since this happened to me. The body has a clock of its own, which is not the time of the world. */
  age(i: Injury) { return this.clock - i.t; }
  /** One slice of time. dt in hours, kept under 0.1 by the caller. */
  step(dt: number, e: Env, a: Act) {
    if (this.dead) return; this.clock += dt; const T = this.tune, w = this.wear(); const wasOuter = this.outer;
    // water on the outside, then through to the inside
    const drip = e.rain * (e.snowing ? 0.22 : 1); this.outer = clamp(this.outer + drip * (1 - w.rain) * 0.34 * dt); if (e.wade > 0.15) { this.feet = 1; const k = smooth(0.35, 1.25, e.wade); if (k > this.outer) { this.outer = Math.min(1, this.outer + k * dt * 40); this.wetHow = 'water'; } if (e.wade > 0.75) this.inner = Math.max(this.inner, Math.min(k, this.inner + k * dt * 30)); } else if (drip > 0.1 && this.outer > wasOuter) this.wetHow = 'rain';
    this.inner = clamp(this.inner + (Math.max(0, this.outer - 0.35) * 0.55 * (1 - 0.5 * w.rain) + (a.do === 'run' ? 0.5 : a.do === 'work' ? 0.22 : 0) * smooth(2, 18, e.air + w.clo * 4)) * dt);
    const dryAir = (0.035 + 0.02 * clamp(e.air / 15) + 0.012 * Math.min(e.wind, 8) / 4 + 0.09 * e.sun) * (e.rain > 0.1 ? 0 : 1), dryHot = clamp(e.radiant / 260) * 0.85 + e.indoor * clamp((e.air - 6) / 16) * 0.28; this.outer = clamp(this.outer - (dryAir + dryHot) * dt); this.inner = clamp(this.inner - (dryAir * 0.55 + dryHot * 0.8 + 0.035) * dt); this.feet = clamp(this.feet - (dryAir * 0.5 + dryHot * 0.7) * dt);
    // heat
    /* legs that have nothing left make little heat */ const spent = 1 - 0.55 * smooth(0.12, 0, this.rest) - 0.2 * smooth(0.1, 0, this.food + this.reserve * 0.15); const met = (Math.min(MET[a.do], MET.rest) + Math.max(0, MET[a.do] - MET.rest) * spent) * (1 + 0.012 * a.load + 1.6 * Math.max(0, a.grade)) * (this.fever ? 1.08 : 1), soggy = 0.35 * this.outer + 0.65 * this.inner; const air = e.air + (e.sun * 4) * (1 - e.indoor); const clo = Math.max(0.12, (w.clo + e.bed) * (1 - 0.74 * soggy) * (1 - (1 - w.wind) * clamp(e.wind / 15) * 0.8)); const cool = smooth(37, 35.6, this.core), R = 0.155 * clo + 0.11 / (1 + 0.8 * Math.sqrt(e.wind)) + 0.03 + 0.045 * cool; const Ts = 33.4 - 5.5 * cool; const lossDry = 2.35 * (Ts - air) / R, evap = soggy * 62 * (1 + 0.05 * e.wind) * smooth(-14, 8, air), dunk = e.wade > 0.9 ? 460 * smooth(0.9, 1.4, e.wade) : e.wade > 0.3 ? 90 * e.wade : 0;
    const cap = 175 * smooth(0, 0.2, this.food + this.reserve * 0.5) * smooth(0, 0.16, this.rest) * smooth(31.6, 33.2, this.core) * (a.do === 'sleep' ? 0.45 : 1); const need = clamp((lossDry + evap + dunk) * T.cold - met * 0.97 - e.radiant - this.warmDrink * 60 + clamp((36.75 - this.core) * 140, 0, 240), 0, cap); this.shiver = lerp(this.shiver, need, 1 - Math.exp(-dt * 14)); const net = met * 0.97 + this.shiver + e.radiant + this.warmDrink * 60 - (lossDry + evap + dunk) * T.cold; this.heat = net;
    const target = 37 + this.fever; if (net < 0 || this.core < target - 0.15) this.core += net / 66 * dt * (net > 0 ? 0.62 : lerp(1, 0.42, smooth(35.4, 33, this.core))); else this.core = lerp(this.core, target + clamp(net / 900, 0, 0.5), 1 - Math.exp(-dt * 1.2)); this.core = clamp(this.core, 24, target + 1.9); this.warmDrink = Math.max(0, this.warmDrink - dt * 1.6);
    const cold = smooth(4, -14, e.air - e.wind * 0.5 - (this.worn.hands ? 0 : 7)) * (1 - e.indoor); this.numb = clamp(this.numb + (Math.max(cold, smooth(35.8, 33.5, this.core)) - this.numb - clamp(e.radiant / 200)) * dt * 1.6);
    // fuel
    const kcal = (met + this.shiver * 0.9) * 0.43 * dt * T.hunger; this.food -= kcal / DAYK; if (this.food < 0) { this.reserve = clamp(this.reserve + this.food * 0.2); this.food = 0; } else if (this.food > 0.5 && this.reserve < 1) { this.reserve = Math.min(1, this.reserve + dt * 0.006); }
    const sweat = 0.034 + (a.do === 'run' ? 0.22 : a.do === 'work' ? 0.1 : a.do === 'walk' ? 0.035 : 0) + 0.05 * smooth(16, 30, air + clo * 2) + (this.fever ? 0.03 : 0); this.water = Math.max(-1, this.water - sweat * dt * 0.68 * T.thirst * (a.do === 'sleep' ? 0.6 : 1));
    if (a.do === 'sleep') this.rest = Math.min(1, this.rest + dt * 0.125 * (this.core < 35.8 ? 0.35 : 1)); else if (a.do === 'rest') this.rest = Math.max(0, this.rest - dt * 0.012 * T.fatigue); else this.rest = Math.max(0, this.rest - dt * T.fatigue * (0.046 + (a.do === 'run' ? 0.09 : a.do === 'work' ? 0.05 : a.do === 'walk' ? 0.008 : 0) + this.shiver / 175 * 0.05) * (this.caffeine > 0 ? 0.55 : 1)); this.caffeine = Math.max(0, this.caffeine - dt); this.painkill = Math.max(0, this.painkill - dt);
    this.wounds(dt, a); this.stages();
    if (this.core < 29.4) this.die('cold'); else if (this.blood < 0.25) this.die('wound'); else if (this.water <= -0.98) this.die('thirst'); else if (this.reserve <= 0) this.die('hunger'); else if (this.core > 41.4) this.die('fever');
  }
  private wounds(dt: number, a: Act) {
    const k = this.tune.injury; let fever = 0; for (const i of this.inj) {
      const age = this.age(i); if (i.id === 'cut') { if (!i.dressed) this.blood = Math.max(0, this.blood - i.sev * 0.055 * dt * k * Math.exp(-age * (0.25 + 0.3 * (1 - i.sev)))); if (!i.clean && age > 9) { i.extra += dt * (i.dressed ? 0.035 : 0.06) * k; if (i.extra > 1 && !this.has('infection')) { this.hurt('infection', 0.25, i.part, `The cut on your ${i.part} was never cleaned`); } } i.sev -= dt * (i.dressed ? 0.014 : 0.007) * (i.clean ? 1.2 : 0.5); }
      else if (i.id === 'sprain') { i.sev += (a.do === 'run' && !i.splint ? 0.12 : a.do === 'walk' && !i.splint ? 0.004 : a.do === 'walk' ? -0.006 : -0.016) * dt; if (i.sev > 1) i.sev = 1; }
      else if (i.id === 'infection') { i.sev += (i.extra > 0 ? -0.03 : i.clean ? -0.006 : 0.016 * k * (this.rest < 0.3 ? 1.5 : 1)) * dt; i.extra = Math.max(0, i.extra - dt); fever = Math.max(fever, 1.0 + 1.9 * i.sev); if (i.sev >= 1) this.die('infection'); }
      else if (i.id === 'gut') { if (age < 0) continue; /* it has not started yet */ i.sev -= dt * 0.026 * (this.water > 0.3 ? 1 : 0.4); this.water -= dt * 0.035 * i.sev * k; this.food = Math.max(0, this.food - dt * 0.02 * i.sev); fever = Math.max(fever, 0.6 * i.sev); }
      else if (i.id === 'poison') { if (age > i.extra) { i.sev += dt * (i.clean ? -0.045 : 0.05 * k); fever = Math.max(fever, 0.5); if (i.sev >= 1) this.die('poison'); this.water -= dt * 0.03 * i.sev; } }
      else if (i.id === 'frostnip') { i.sev -= dt * (this.core > 36.2 ? 0.05 : 0); }
    }
    this.inj = this.inj.filter((i) => i.sev > 0.02); this.fever = approach(this.fever, fever, dt * 0.5); if (!this.inj.some((i) => i.id === 'cut' && !i.dressed)) this.blood = Math.min(1, this.blood + dt * 0.012);
  }
  private stages() { const c = this.core, s = c > 36.2 ? 0 : c > 35 ? 1 : c > 33.4 ? 2 : c > 32 ? 3 : 4; if (s > this.stage) { const how = this.wetHow === 'water' ? 'your clothes full of the river' : 'your clothes soaked through'; const wet = this.outer * 0.35 + this.inner * 0.65 > 0.45; this.log('cold', s === 1 ? (wet ? `You began to shiver, ${how}, and did not stop to dry` : 'You began to shiver and went on') : s === 2 ? 'Your hands stopped doing what you told them' : s === 3 ? 'You lost track of what you were doing' : 'The shivering stopped, and it felt like warmth'); } this.stage = s;
    const th = this.water > 0.22 ? 0 : this.water > -0.05 ? 1 : this.water > -0.5 ? 2 : 3; if (th > this.dry) this.log('thirst', th === 1 ? 'Your mouth was dry and you put it off' : th === 2 ? `You had drunk nothing for ${Math.max(6, Math.round(this.clock - this.drank))} hours` : 'You knew where there was water, and you were not walking towards it'); this.dry = th;
    const hu = this.food > 0.14 ? 0 : this.food > 0 ? 1 : this.reserve > 0.55 ? 2 : 3; if (hu > this.lean) this.log('hunger', hu === 1 ? 'You were running on very little and did nothing about it' : hu === 2 ? (this.clock - this.ate > 15 ? `You had gone ${Math.round(this.clock - this.ate)} hours without a meal` : 'You were burning more than you ate, and you knew it') : 'Your belt was on its last hole, and you were still eating nothing'); this.lean = hu;
  }
  die(why: string) { if (!this.dead) this.dead = why; }
  eat(kcal: number, l = 0) { this.bite = this.clock; if (kcal > 60) this.ate = this.clock; if (l > 0.1) this.drank = this.clock; this.food = Math.min(1.15, this.food + kcal / DAYK); this.water = Math.min(1, this.water + l * 0.42); }
  drink(l: number) { this.drank = this.clock; this.water = Math.min(1, this.water + l * 0.42); }
  /** 0..1 multipliers for moving about. */
  pace() { const sp = this.has('sprain'), b = 1 - 0.55 * (sp ? sp.sev * (sp.splint ? 0.45 : 1) * (this.painkill > 0 ? 0.6 : 1) : 0); return b * lerp(0.62, 1, smooth(33, 35.6, this.core)) * lerp(0.6, 1, smooth(0.25, 0.7, this.blood)) * lerp(0.75, 1, smooth(0, 0.15, this.rest)) * lerp(0.8, 1, smooth(0, 0.12, this.food + this.reserve * 0.15)); }
  steady() { return clamp(1 - 0.6 * smooth(20, 160, this.shiver) - 0.35 * this.numb - 0.25 * smooth(0.25, 0, this.rest) - (this.fever ? 0.15 : 0), 0.08, 1); }
  save() { const { log, ...o } = this; void log; return JSON.parse(JSON.stringify(o)); }
  load(o: any) { Object.assign(this, JSON.parse(JSON.stringify(o))); for (const i of this.inj) if (i.t > this.clock + 6) i.t = this.clock; /* older pages had these on the wrong clock */ }
}
