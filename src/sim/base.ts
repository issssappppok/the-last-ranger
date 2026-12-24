import { clamp, smooth } from '../core/math';
import { Bag, ITEMS } from './items';
import { Fire, newFire } from './fire';
import type { World } from '../world/world';
import type { Wx } from './weather';

export interface Upgrade { id: string; name: string; need: Record<string, number>; hours: number; text: string; done: string; tag?: string; after?: string; }
export const UPGRADES: Upgrade[] = [
  { id: 'stove', name: 'Mend the stove', need: { resin: 2, nails: 4, bone: 1 }, hours: 2.5, text: 'The back plate is cracked and half the heat goes up the pipe. Bone ash and pitch would seal it.', done: 'It draws properly now. Less wood, more room.' }, { id: 'insul', name: 'Chink the walls', need: { moss: 14 }, hours: 3, text: 'You can see daylight between the logs on the north side. Bog moss, rammed in tight.', done: 'The lamp flame stands up straight now.', tag: 'insul' }, { id: 'workbench', name: 'Build a workbench', need: { board: 4, nails: 12 }, hours: 2.5, text: 'Something heavy enough to lean on.', done: 'Somewhere to do a thing properly.', tag: 'workbench' },
  { id: 'smokehouse', name: 'Build a smokehouse', need: { board: 6, pole: 6, nails: 14 }, hours: 5, text: 'Downwind of the door, and not too near it. Everything with a nose will know.', done: 'Alder smoke, all night, and it keeps till spring.', tag: 'smokehouse' }, { id: 'garden', name: 'Dig a garden', need: { pole: 8, cordage: 2 }, hours: 6, text: 'Potatoes and cabbage in the clearing, a fence the deer will take as a suggestion.', done: 'Four rows. Nothing to do now but wait and swear at hares.', tag: 'garden' }, { id: 'mapwall', name: 'Make a map wall', need: { newspaper: 6, charcoal: 2, nails: 4 }, hours: 1.5, text: 'The whole valley, drawn large, somewhere I can stand back from it.', done: 'It looks smaller up there. It looks like somebody planned it.' },
];
export interface Smoking { id: string; n: number; t: number; }
export class Base {
  temp = 9; stove: Fire; pile = 34; pilew = 0.08; chest = new Bag(); up: Record<string, number> = {}; lamp = false; lampf = 0.7; door = 0; hut = 0; barrel = 0.8; garden: { planted: number; water: number; hares: number } | null = null; smoke: Smoking[] = []; clock = 2; visits = 0; x: number; z: number; kettle = false;
  constructor(w: World) { const p = w.solids.pt('cabin', 'stove'); this.stove = newFire(1, 'stove', p[0], p[1], p[2]); this.stove.ember = 0; this.stove.stage = 'laid'; this.x = w.solids.byId.cabin.x; this.z = w.solids.byId.cabin.z; const c = this.chest; c.add('tin', 4); c.add('oats', 6); c.add('beans', 3); c.add('coffee', 4); c.add('newspaper', 5, 0.05); c.add('paraffin', 2); c.add('cloth', 3); c.add('nails', 18); c.add('cordage', 2); c.add('hat', 1); c.add('iodine', 1); }
  step(dt: number, wx: Wx, inside: boolean) {
    const tau = 5.2 + (this.up.insul ? 5.5 : 0), out = wx.temp - 0.4; const f = this.stove, p = (f.stage === 'lit' ? 8.4 * (0.35 + 0.65 * f.flame) : f.stage === 'embers' ? 3.4 * f.ember : 0) * (this.up.stove ? 1.45 : 1); const leak = this.door > 0.5 ? 6 : 1; this.temp += ((out + 3 - this.temp) / tau * leak + p + (inside ? 0.25 : 0)) * dt; if (this.temp > 27) this.temp -= (this.temp - 27) * Math.min(1, dt * 2); if (this.lamp) { this.lampf = Math.max(0, this.lampf - dt * 0.055); if (!this.lampf) this.lamp = false; }
    this.barrel = clamp(this.barrel + (wx.snowing ? 0 : wx.rain * 0.05 * dt) - (wx.temp > 18 ? 0.002 * dt : 0)); if (this.pilew > 0.1) this.pilew = Math.max(0.1, this.pilew - dt * 0.004);
    if (this.garden && this.garden.planted > 0) { const g = this.garden; g.water = clamp(g.water + wx.rain * 0.09 * dt - (0.004 + 0.012 * smooth(12, 26, wx.temp)) * dt); }
  }
  /** Garden: 0 bare .. 1 ready. */
  crop(t: number, wx: Wx) { const g = this.garden; if (!g || g.planted <= 0) return 0; void wx; return clamp((t - g.planted) / (24 * 14)) * (g.water > 0.05 ? 1 : 0.8); }
  smoked(t: number) { return this.smoke.filter((s) => t - s.t > 20); }
  save() { return { temp: this.temp, stove: this.stove, pile: this.pile, pilew: this.pilew, chest: this.chest.s, up: this.up, lamp: this.lamp, lampf: this.lampf, door: this.door, hut: this.hut, barrel: this.barrel, garden: this.garden, smoke: this.smoke, clock: this.clock, visits: this.visits }; }
  load(d: any) { const { chest, ...o } = d; Object.assign(this, o); this.chest.s = chest; }
}
export { ITEMS };
