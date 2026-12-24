import { load } from './bundle.mjs';
import { writePNG } from './png.mjs';
const { Terrain } = await load('src/world/terrain.ts');
const { Biome } = await load('src/world/biome.ts');
const { Trees, SPECIES } = await load('src/world/trees.ts');
const t = new Terrain(1987); console.time('biome'); const b = new Biome(t); console.timeEnd('biome'); console.time('trees'); const tr = new Trees(t, b, 1987); console.timeEnd('trees');
console.log('trees', tr.n, 'rocks', tr.nRocks, 'logs', tr.nLogs); const c = new Array(9).fill(0); for (let i = 0; i < tr.n; i++) c[tr.sp[i]]++; console.log(SPECIES.map((s, i) => s.id + ':' + c[i]).join(' '));
const W = 1024, img = new Uint8Array(W * W * 3);
for (let k = 0; k < W * W; k++) { const s = b.splat, d = b.dyn; let col = [95, 78, 55]; const mix = (a, w) => { for (let q = 0; q < 3; q++) col[q] = col[q] * (1 - w) + a[q] * w; }; mix([150, 110, 60], s[k * 4 + 3] / 255); mix([80, 105, 50], s[k * 4] / 255); mix([140, 150, 80], s[k * 4 + 1] / 255); mix([60, 48, 38], s[k * 4 + 2] / 255); mix([150, 145, 135], d[k * 4 + 3] / 255); mix([40, 38, 38], d[k * 4 + 1] / 255); mix([200, 170, 120], d[k * 4] / 255); if (t.h[(Math.floor(k / W) * 2) * 2048 + (k % W) * 2] < 0) col = [50, 80, 120]; img[k * 3] = col[0]; img[k * 3 + 1] = col[1]; img[k * 3 + 2] = col[2]; }
const C = [[20, 60, 35], [40, 90, 60], [170, 200, 120], [120, 150, 40], [90, 140, 110], [150, 140, 130], [10, 10, 10], [60, 130, 70], [90, 110, 60]];
for (let i = 0; i < tr.n; i++) { const a = Math.floor((tr.x[i] + 1024) / 2), e = Math.floor((tr.z[i] + 1024) / 2), k = (e * W + a) * 3; const q = C[tr.sp[i]]; img[k] = q[0]; img[k + 1] = q[1]; img[k + 2] = q[2]; }
writePNG('shots/trees.png', W, W, img);
