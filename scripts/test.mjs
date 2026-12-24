// Runs the headless test suites, several at a time.  node scripts/test.mjs [suite ...] [-t "part of a test name"]
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2), ti = args.indexOf('-t'), filter = ti >= 0 ? args.splice(ti, 2)[1] : '';
const all = readdirSync('tests').filter((f) => f.endsWith('.test.ts')).map((f) => f.slice(0, -8)), pick = args.length ? all.filter((s) => args.includes(s)) : all;
const dir = `build/test_${process.pid}`; mkdirSync(dir, { recursive: true });
await build({ entryPoints: pick.map((s) => `tests/${s}.test.ts`), bundle: true, format: 'esm', platform: 'node', outdir: dir, outExtension: { '.js': '.mjs' }, logLevel: 'error', sourcemap: 'inline' });
const results = [], t0 = Date.now(), n = Math.max(1, Math.min(4, availableParallelism())); let next = 0;
const one = (s) => new Promise((done) => {
  const url = pathToFileURL(resolve(dir, s + '.test.mjs')).href, p = spawn(process.execPath, ['--enable-source-maps', '--input-type=module', '-e', `const m = await import(${JSON.stringify(url)}); await m.go(${JSON.stringify(s)}, ${JSON.stringify(filter)});`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let o = ''; const t = Date.now(); p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d));
  p.on('close', (code) => { const i = o.lastIndexOf('@@'); let r = []; if (i >= 0) { try { r = JSON.parse(o.slice(i + 2)); } catch { /* below */ } o = o.slice(0, i); } if (!r.length && !filter) r = [{ suite: s, name: 'suite did not finish', ok: false, ms: Date.now() - t, info: 'exit ' + code }]; results.push(...r); if (o.trim()) console.log(`\n${s}  ${((Date.now() - t) / 1000).toFixed(1)} s\n${o.trimEnd()}`); done(); });
});
await Promise.all(Array.from({ length: n }, async () => { while (next < pick.length) await one(pick[next++]); }));
rmSync(dir, { recursive: true, force: true });
const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length} of ${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`); for (const b of bad) console.log(`  FAILED ${b.suite}: ${b.name}  (${String(b.info).split('\n')[0]})`);
if (!filter && pick.length === all.length) writeFileSync('docs/test-results.json', JSON.stringify({ passed: results.length - bad.length, total: results.length, seconds: Math.round((Date.now() - t0) / 1000), results }, null, 1));
process.exit(bad.length ? 1 : 0);
