import { go, ok, test } from './kit';
import { Settler } from './bot';

test('careful player, Unforgiving mode: gets well into winter', () => { const d = new Settler('unforgiving', 7); d.skilled = true; const r = d.careful(); const pct = Math.round(100 * r.free / r.light); ok(r.day >= 45, `died of ${r.died} on day ${r.day}: ${r.lines.join(' / ')}`); if (r.died) ok(r.lines.length >= 2, 'nothing to explain it'); return r.died ? `died of ${r.died} on day ${r.day}` : `alive on day ${r.day}`; });
export { go };
