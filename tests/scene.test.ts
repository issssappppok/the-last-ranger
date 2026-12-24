import { go, must, ok, test } from './kit';
import { Driver } from './driver';
import { ITEMS } from '../src/game';
import { sunTimes } from '../src/core/cal';
import type { Print } from '../src/sim/tracks';

/** The definition of done, by hand: a storm at dusk, washed-out tracks, the last dry tinder, the birds, and a page. */
const evening = (mode: string, seed: number) => {
  const d = new Driver(mode, seed), g = d.g, say: string[] = []; d.tools(); d.until(6, 17.9); const L = g.w.solids.pt('bridge', 'west'), F = g.w.solids.pt('fordshelter', 'fire'), T = [L[0], L[2]];
  // one piece of dry tinder left, some wood on my back
  for (const s of [...g.bag.s]) if (ITEMS[s.id].tinder) g.bag.take(s.id, s.n); g.give('birchbark', 1, 0.06); g.give('kindling', 6, 0.15); g.give('log', 3, 0.15); d.at(T[0], T[1]); d.run(2); const calm = g.hush, dry0 = g.body.outer, set = sunTimes(g.time).set;
  { const s0 = g.w.solids.pt('fordshelter', 'sleep'); ok(d.walk(s0[0] + 26, s0[2] + 14, { r: 5, max: 420 }), `could not walk up the river, got to ${g.p.x.toFixed(0)},${g.p.z.toFixed(0)}`); } ok(g.wx.rain > 3 && g.wx.wind > 8, `not much of a storm: rain ${g.wx.rain.toFixed(1)}, wind ${g.wx.wind.toFixed(0)}`); ok(Math.abs(g.hour - set) < 1.6, `not dusk: ${g.hour.toFixed(1)}, sunset ${set.toFixed(1)}`); ok(g.body.outer > dry0 + 0.05 || g.body.worn.over, 'the rain did not wet me'); say.push(`${g.hour.toFixed(1)} h, rain ${g.wx.rain.toFixed(0)} mm/h`);
  // prints that hang together, from where I stand to the rock
  const all: Print[] = []; g.tracks.near(94, -190, 48, g.time, all, 6000); const P = all.filter((p) => p.who >= 900 && p.s > 0.04); ok(P.length > 12, `only ${P.length} prints left`); const mean = P.reduce((s, p) => s + p.s, 0) / P.length; ok(mean < 0.45, `they are not washed out: ${mean.toFixed(2)}`);
  const near = P.map((p, i) => ({ i, d: Math.hypot(p.x - g.p.x, p.z - g.p.z) })).sort((a, b) => a.d - b.d)[0]; ok(near.d < 26, `the nearest is ${near.d.toFixed(0)} m away`); const from = new Map<number, number>([[near.i, -1]]), q = [near.i]; let end = -1; while (q.length && end < 0) { const i = q.shift()!; if (Math.hypot(P[i].x - F[0], P[i].z - F[2]) < 6) { end = i; break; } for (let k = 0; k < P.length; k++) if (!from.has(k) && Math.hypot(P[k].x - P[i].x, P[k].z - P[i].z) < 4.6) { from.set(k, i); q.push(k); } } ok(end >= 0, 'the trail breaks off before the shelter'); const way: Print[] = []; for (let k = end; k >= 0; k = from.get(k)!) way.unshift(P[k]); for (const p of way) d.walk(p.x, p.z, { r: 1.5, max: 30 }); say.push(`${way.length} prints followed, strength ${mean.toFixed(2)}`);
  const wet = g.body.outer; d.at(F[0] + 1.05, F[2] + 0.45, F[1]); d.run(1); ok(g.local.rain < g.wx.rain * 0.35, 'it rains in here as well'); must(d.campfire([F[0], F[2]]), 'the fire'); ok(!g.bag.s.some((s) => ITEMS[s.id].tinder), 'there was more tinder'); const f = g.fires[g.fires.length - 1]; ok(f.stage === 'lit', 'the fire is ' + f.stage); say.push('one try for the fire');
  d.run(3); ok(calm < 0.2 && g.hush > 0.6, `the birds: ${calm.toFixed(2)} before, ${g.hush.toFixed(2)} now`); say.push(`quiet ${calm.toFixed(2)} to ${g.hush.toFixed(2)}`);
  const n0 = Object.keys(g.story.clues).length; must(d.do('fordshelter', 'page', 'Pull')); ok(Object.keys(g.story.clues).length > n0, 'the page said nothing'); const c0 = g.body.core; d.wait(2.5); ok(!g.over, 'died by the fire'); ok(g.body.core > c0 - 0.3 && g.body.outer < Math.max(0.12, wet), `it does not warm me: ${c0.toFixed(1)} to ${g.body.core.toFixed(1)}`); return say.join('; ');
};
test('the storm at dusk, Ranger mode', () => evening('ranger', 1987));
test('the storm at dusk, another valley seed', () => evening('ranger', 7));
test('the storm at dusk, Unforgiving mode', () => evening('unforgiving', 42));
export { go };
