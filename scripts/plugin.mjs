// `import code from 'worker:name'` gives the bundled source of src/audio/name.ts as a string.
import { build } from 'esbuild';
export const workers = { name: 'workers', setup(b) { b.onResolve({ filter: /^worker:/ }, (a) => ({ path: a.path.slice(7), namespace: 'worker' })); b.onLoad({ filter: /.*/, namespace: 'worker' }, async (a) => { const r = await build({ entryPoints: [`src/audio/${a.path}.ts`], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, logLevel: 'error' }); return { contents: r.outputFiles[0].text, loader: 'text' }; }); } };
