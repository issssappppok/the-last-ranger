import { load } from './bundle.mjs';
import { writePNG } from './png.mjs';
const { Terrain } = await load('src/world/terrain.ts');
const { PLACES, TRAILS, HALF } = await load('src/world/layout.ts');
const { spline } = await load('src/core/math.ts');
console.time('gen'); const t = new Terrain(1987); console.timeEnd('gen');
const W = 1024, img = new Uint8Array(W * W * 3);
let mn = 1e9, mx = -1e9; for (const v of t.h) { if (v < mn) mn = v; if (v > mx) mx = v; }
console.log('min', mn, 'max', mx);
for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
  const x = -HALF + (i + 0.5) * 2, z = -HALF + (j + 0.5) * 2, h = t.height(x, z), [nx, ny, nz] = t.normal(x, z, 2);
  const l = Math.max(0, nx * -0.5 + ny * 0.62 + nz * -0.6); let c = h < 0 ? [40, 70, 110] : h < 30 ? [90, 120, 70] : h < 90 ? [110, 125, 80] : [140, 130, 110];
  const s = t.slope(x, z); if (s > 0.9) c = [120, 110, 105];
  const con = Math.abs(((h / 10) % 1 + 1) % 1) < 0.06 + s * 0.02 ? 0.75 : 1;
  const r = t.riverAt(x, z); if (r && r.d < r.s.w && h < r.s.bed + 1) c = [60, 110, 160];
  const k = (j * W + i) * 3; for (let q = 0; q < 3; q++) img[k + q] = Math.min(255, c[q] * (0.35 + 0.85 * l) * con);
}
const dot = (x, z, r, c) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = Math.round((x + HALF) / 2) + i, b = Math.round((z + HALF) / 2) + j; if (a >= 0 && b >= 0 && a < W && b < W) { const k = (b * W + a) * 3; img[k] = c[0]; img[k + 1] = c[1]; img[k + 2] = c[2]; } } };
for (const tr of TRAILS) for (const p of spline(tr.pts, 3)) dot(p[0], p[1], 0, [230, 200, 120]);
for (const p of PLACES) dot(p.x, p.z, 3, [255, 60, 40]);
writePNG('shots/map.png', W, W, img);
for (const p of PLACES) console.log(p.id.padEnd(12), 'y', t.height(p.x, p.z).toFixed(1), 'slope', t.slope(p.x, p.z).toFixed(2));
for (const tr of TRAILS) { let m = 0, at; const s = spline(tr.pts, 4); for (let i = 1; i < s.length; i++) { const g = Math.abs(t.height(s[i][0], s[i][1]) - t.height(s[i - 1][0], s[i - 1][1])) / Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (g > m) { m = g; at = s[i]; } } console.log('trail', tr.id, 'max grade', m.toFixed(2), at.slice(0, 2).map((v) => v.toFixed(0)).join()); }
