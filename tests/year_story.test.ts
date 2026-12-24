import { go, ok, test } from './kit';
import { Settler } from './bot';

test('careful player, Story mode: a whole year by hand', () => { const d = new Settler('story', 1987); const r = d.careful(); const pct = Math.round(100 * r.free / r.light); ok(!r.died, `died of ${r.died} on day ${r.day}`); ok(r.stage < 3, 'came close to dying of cold'); return `alive on day ${r.day}, coldest ${r.core.toFixed(1)} C, ${pct}% of daylight free`; });
export { go };
