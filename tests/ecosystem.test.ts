import { go, ok, test } from './kit';
import { World } from '../src/world/world';
import { Weather } from '../src/sim/weather';
import { Tracks } from '../src/sim/tracks';
import { Fauna, GC, GN, Kd } from '../src/sim/fauna';
import { Rng } from '../src/core/rng';
import { sunPos } from '../src/core/cal';

const w = new World(1987); const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
interface Year { rows: number[][]; F: Fauna; browse: number; }
/** A year with nobody in the valley, or with somebody who takes too much. */
const year = (seed: number, meddle?: (F: Fauna, day: number) => void): Year => {
  const x = new Weather(seed), tr = new Tracks(w, x), F = new Fauna(w, x, tr, new Rng('fauna' + seed), () => {}); const rows: number[][] = []; let day = -1, browse = 0;
  /** Young growth where the herds live, against what could grow there. */
  const home = F.g.filter((g) => g.k === Kd.Deer).map((g) => [g.x, g.z]), cells: number[] = []; for (let k = 0; k < GN * GN; k++) { const cx = -1024 + (k % GN + 0.5) * GC, cz = -1024 + (Math.floor(k / GN) + 0.5) * GC; if (F.capB[k] > 0.1 && home.some(([a, b]) => Math.hypot(a - cx, b - cz) < 200)) cells.push(k); }
  for (let t = 14; t < 60 * 24 + 14; t += 0.1) { const wx = x.at(t), d = Math.floor(t / 24); if (d !== day) { day = d; meddle?.(F, d); rows.push([d, F.count(Kd.Deer), F.count(Kd.Wolf), F.count(Kd.Bear), F.count(Kd.Fox), F.count(Kd.Hare), F.count(Kd.Raven)]); if (d === 54) browse = mean(cells.map((k) => F.browse[k] / F.capB[k])); } F.step(0, 0.1, { t, wx, light: 1, sky: Math.max(0, Math.min(1, Math.sin(sunPos(t).el) * 4 + 0.3)), px: -44, py: 25, pz: 118, pyaw: 0, noise: 0, pv: 0, crouch: false, lamp: false, meat: 0, blood: false, weak: 0, fire: 99, indoor: true, snowk: 0, people: [] }); }
  return { rows, F, browse };
};
const NAME = ['', 'deer', 'wolves', 'bears', 'foxes', 'hares', 'ravens'], LOW = [0, 14, 3, 2, 3, 25, 6], HIGH = [0, 75, 14, 6, 16, 190, 24];
for (const seed of [1987, 7, 42]) test(`a whole year with nobody in it, seed ${seed}`, () => { const { rows } = year(seed); for (const r of rows) for (let k = 1; k < 7; k++) ok(r[k] >= LOW[k] && r[k] <= HIGH[k], `day ${r[0]}: ${r[k]} ${NAME[k]}`); const deer = rows.map((r) => r[1]), hare = rows.map((r) => r[5]); ok(Math.max(...deer) - Math.min(...deer) >= 4 && Math.max(...hare) - Math.min(...hare) >= 15, 'nothing ever changed'); const a = rows[0], z = rows[rows.length - 1]; return NAME.slice(1).map((n, i) => `${n} ${a[i + 1]}-${Math.max(...rows.map((r) => r[i + 1]))}-${z[i + 1]}`).join(', '); });
test('too much hunting is felt all year: fewer deer, thin wolves, more green', () => { const calm = year(1987), hit = year(1987, (F, day) => { if (day >= 8 && day <= 24) for (let i = 0; i < 2; i++) { const a = F.of(Kd.Deer).filter((q) => q.size > 0.7)[0]; if (a && F.count(Kd.Deer) > 7) F.kill(a, 'you', day * 24); F.dead = F.dead.filter((q) => q.cause !== 'you'); } }); const a = calm.rows[50], b = hit.rows[50]; ok(b[1] < a[1] * 0.6, `deer ${b[1]} against ${a[1]}`); ok(b[2] <= a[2] - 2, `wolves ${b[2]} against ${a[2]}`); ok(hit.browse > calm.browse + 0.02, 'the plants did not notice'); return `in February: deer ${b[1]} instead of ${a[1]}, wolves ${b[2]} instead of ${a[2]}, young growth at ${Math.round(hit.browse * 100)}% instead of ${Math.round(calm.browse * 100)}%`; });
test('without wolves the deer eat the valley bare', () => { const calm = year(7), none = year(7, (F) => { F.a = F.a.filter((a) => a.k !== Kd.Wolf); }); const a = calm.rows[50], b = none.rows[50]; ok(b[1] > a[1] + 6, `deer ${b[1]} against ${a[1]}`); ok(none.browse < calm.browse - 0.01, 'the plants did not notice'); return `deer in February: ${b[1]} instead of ${a[1]}, young growth at ${Math.round(none.browse * 100)}% instead of ${Math.round(calm.browse * 100)}%`; });
export { go };
