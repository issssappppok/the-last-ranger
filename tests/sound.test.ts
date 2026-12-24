import { ok, test } from './kit';
export { go } from './kit';
import { forge, LOOP, SFX, SR } from '../src/audio/forge';
import { BIRD, SPEAK } from '../src/audio/dsp';
// @ts-expect-error the game itself has no Node types, and needs none
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// Nobody can listen in a test, but a sound that is silent, broken, clipped or clicks can be found by looking at it.
const FLOORS = ['needles', 'moss', 'grass', 'mud', 'rock', 'gravel', 'leaf', 'ash', 'water', 'wood', 'snow', 'ice', 'stone'];
interface Look { sec: number; peak: number; rms: number; clip: number; dc: number; seam: number; like: number; step: number; edge: number; hz: number; }
function look(key: string, x = forge(key).ch[0]): Look {
  const n = x.length; let peak = 0, s = 0, dc = 0, clip = 0, step = 0, turn = 0; for (let i = 0; i < n; i++) { const v = x[i]; ok(Number.isFinite(v), `${key} has a broken sample at ${(i / SR).toFixed(2)} s`); const a = Math.abs(v); peak = Math.max(peak, a); s += v * v; dc += v; if (a > 0.999) clip++; if (i) { step += (v - x[i - 1]) ** 2; if (v * x[i - 1] < 0) turn++; } }
  const seam = Math.abs(x[0] - x[n - 1]); let like = 0; for (let i = 1; i < n; i++) if (Math.abs(x[i] - x[i - 1]) >= seam) like++; /* how many steps inside the sound are as large as the one where it begins again */
  return { sec: n / SR, peak, rms: Math.sqrt(s / n), clip, dc: dc / n, seam, like: like / n, step: Math.sqrt(step / n), edge: Math.abs(x[n - 1]), hz: turn / 2 / (n / SR) };
}
/** A step at the seam is a click only if it is large and the sound has hardly any like it. The snaps of a fire may lie right across the seam. */
const clicks = (q: Look) => q.seam >= 0.05 + q.step * 4 && q.like < 0.0005;
function all(keys: string[], loops = false) {
  let lo = 9, hi = 0; for (const k of keys) { const q = look(k); ok(q.sec > 0.02, `${k} has no length`); ok(q.rms > 0.004, `${k} is silent`); ok(q.peak <= 1.001 && q.clip < 40, `${k} is clipped (peak ${q.peak.toFixed(2)})`); ok(Math.abs(q.dc) < 0.05, `${k} is off centre by ${q.dc.toFixed(3)}`); if (loops) ok(!clicks(q), `${k} clicks where it repeats (${q.seam.toFixed(2)})`); else ok(q.edge < 0.02, `${k} is cut off at its end`); lo = Math.min(lo, q.rms); hi = Math.max(hi, q.rms); }
  return `${keys.length} sounds, loudness ${lo.toFixed(3)} to ${hi.toFixed(2)}`;
}
test('every single sound is heard, whole and unclipped', () => all(Object.keys(SFX).map((k) => 'sfx:' + k)));
test('every bed of sound repeats without a click', () => { for (const k of Object.keys(LOOP)) { if (/fire|blaze|rain|frogs|insects|lap|clock/.test(k)) continue; /* full of sudden sounds by nature */ const x = Float32Array.from(forge('loop:' + k).ch[0]), n = x.length, gap = x[0] + 0.1 + 8 * look(k, x).step - x[n - 1]; for (let i = n - 400; i < n; i++) x[i] += gap * (i - n + 401) / 400; ok(clicks(look(k, x)), `the test would miss a click in ${k}`); } return all(Object.keys(LOOP).map((k) => 'loop:' + k), true); });
test('a footstep for every kind of ground', () => all(FLOORS.map((k) => 'step:' + k)));
test('every bird has its song', () => all(Object.keys(BIRD).map((k) => 'bird:' + k)));
test('every voice speaks, and no two sound the same', () => { const T = 'The same line, said by everybody.', L = Object.keys(SPEAK), r = all(L.map((k) => `say:${k}:${T}`)), f = L.map((k) => SPEAK[k]).map((s) => `${s.f}/${s.k}/${s.rough}`); ok(new Set(f).size === L.length, 'two voices are the same'); return r; });
test('thunder cracks when it is near and only rolls when it is far', () => { const m = (k: string) => [0, 1, 2].reduce((a) => a + look(k).hz / 3, 0), n = m('thunder:0.95'), f = m('thunder:0.15'); all(['thunder:0.15', 'thunder:0.5', 'thunder:0.95']); ok(n > f * 1.3, `near ${n.toFixed(0)} Hz, far ${f.toFixed(0)} Hz`); return `about ${n.toFixed(0)} Hz near, ${f.toFixed(0)} Hz far`; });
test('every sound the game asks for exists', () => {
  const src: string[] = [], walk = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(d + '/' + f.name) : f.name.endsWith('.ts') && src.push(readFileSync(d + '/' + f.name, 'utf8')); }; ok(existsSync('src/game.ts'), 'run the tests from the project folder'); walk('src'); const want = new Set<string>();
  for (const t of src) for (const m of t.matchAll(/\bsfx\(([^,)]*)/g)) for (const q of m[1].matchAll(/'([a-z_0-9]+)'/g)) want.add(q[1]); for (const t of src) for (const m of t.matchAll(/'sfx:([a-z_0-9]+)'|'sfx', \{ id: '([a-z_0-9]+)'|\bui\('([a-z]+)'\)/g)) if (m[1] || m[2]) want.add(m[1] ?? m[2]);
  const miss = [...want].filter((k) => !SFX[k]); ok(!miss.length, 'no such sound: ' + miss.join(', ')); ok(want.size > 60, `only ${want.size} names found`); return `${want.size} names`;
});
