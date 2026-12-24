// Bundles a TypeScript entry for Node and imports it. Used by tests and debug scripts.
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
export async function load(entry) {
  mkdirSync('build/node', { recursive: true });
  const out = `build/node/${entry.replace(/[^a-z0-9]/gi, '_')}_${process.pid}.mjs`;
  await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', sourcemap: 'inline' });
  return import(pathToFileURL(out).href + '?t=' + Date.now());
}
