import { go, ok, test } from './kit';
import { Settler } from './bot';

test('careful player, Ranger mode: a whole year in another valley seed', () => { const d = new Settler('ranger', 7); const r = d.careful(); const pct = Math.round(100 * r.free / r.light); ok(!r.died, `died of ${r.died} on day ${r.day}: ${r.lines.join(' / ')}`); return `alive on day ${r.day}, coldest ${r.core.toFixed(1)} C, ${pct}% of daylight free`; });
export { go };
