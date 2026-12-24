import { go, ok, test } from './kit';
import { Settler } from './bot';

test('careful player, Ranger mode: a whole year by hand', () => { const d = new Settler('ranger', 1987); const r = d.careful(); const pct = Math.round(100 * r.free / r.light); ok(!r.died, `died of ${r.died} on day ${r.day}: ${r.lines.join(' / ')}`); ok(r.day >= 60, 'only reached day ' + r.day); ok(pct > 20, `only ${pct}% of the daylight left over`); return `alive on day ${r.day}, coldest ${r.core.toFixed(1)} C, ${pct}% of daylight free`; });
export { go };
