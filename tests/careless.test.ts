import { go, ok, test } from './kit';
import { Settler } from './bot';

/** Each of them ignores one thing. Each must be able to read afterwards what it was. */
const run = (name: string, kind: 'homebody' | 'wanderer' | 'nofire' | 'winterwalk', by: number, own: RegExp) => { test(`careless player, ${name}: dies, and can see why`, () => { const d = new Settler('ranger', 1987), r = d.careless(kind, by + 1); ok(r.died, `still alive on day ${r.day}`); const mine = d.g.ledger.l.filter((l) => l.own); ok(mine.length > 0, 'no decision was written down'); ok(r.lines.length >= 3, 'the last page is too thin: ' + r.lines.join(' / ')); ok(own.test(r.lines.join(' ')), 'it does not name the reason: ' + r.lines.join(' / ')); return `day ${r.day}, ${r.died}: ${r.lines.slice(0, -1).slice(-2).join(' ')}`; }); };
run('never leaves the cabin', 'homebody', 30, /eating nothing|last of the food|without a meal/); run('walks on through snow and sleeps where they stand', 'wanderer', 9, /cold|shiver|legs folded/); run('never lights the stove', 'nofire', 20, /cold|shiver|fire/); run('goes for a long walk in January', 'winterwalk', 54, /cold|shiver/);
test('the same mistakes cost less in Story mode', () => { const a = new Settler('ranger', 1987).careless('wanderer', 12), b = new Settler('story', 1987).careless('wanderer', 12); ok(b.day > a.day || b.core > a.core + 1, `Ranger day ${a.day} at ${a.core.toFixed(1)}, Story day ${b.day} at ${b.core.toFixed(1)}`); return `Ranger: day ${a.day}. Story: ${b.died ? 'day ' + b.day : 'still going on day ' + b.day}`; });
export { go };
