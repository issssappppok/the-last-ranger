import { clamp, smooth } from '../core/math';
import { hash2 } from '../core/rng';
import { HALF, PLACES } from '../world/layout';
import { bogE, lakeE } from '../world/terrain';
import type { World } from '../world/world';
import type { Weather } from './weather';

/** Things that can be picked. Nodes sit where the ground suits them and come and go with the season. */
export interface FloraDef { id: string; n: number; from: number; to: number; item: string | null; get: [number, number]; look: number; again: number; wet: boolean; size: number; fit: (q: Site) => number; }
interface Site { x: number; z: number; h: number; sl: number; forest: number; wet: number; leaf: number; grass: number; moss: number; meadow: number; char: number; bog: number; lake: number; old: number; ever: number; hut: number; }
export const LOOK = { deadfall: 0, stump: 1, herb: 2, berry: 3, mush: 4, shrub: 5, reed: 6, feather: 7, grass: 8, pad: 9 };
const F: FloraDef[] = []; const add = (id: string, n: number, from: number, to: number, item: string | null, get: [number, number], look: number, again: number, size: number, fit: (q: Site) => number, wet = false) => F.push({ id, n, from, to, item, get, look, again, wet, size, fit });
add('deadfall', 1500, 0, 99, 'kindling', [3, 6], LOOK.deadfall, 14, 1, (q) => q.forest * 1.2 * (q.sl < 0.8 ? 1 : 0) + 0.3 * q.char); add('stump', 280, 0, 99, 'fatwood', [2, 3], LOOK.stump, 999, 1, (q) => q.forest * q.ever * (q.h > 24 && q.wet < 0.3 ? 1 : 0.1)); add('drygrass', 260, 0, 99, 'drygrass', [3, 5], LOOK.grass, 5, 1, (q) => q.meadow * (q.wet < 0.35 ? 1 : 0)); add('feather', 70, 0, 99, 'feather', [1, 3], LOOK.feather, 6, 1, (q) => 0.3 + 0.4 * q.meadow);
add('nettle', 130, 6, 45, 'nettle', [3, 6], LOOK.herb, 12, 1, (q) => q.hut * 1.5 + 0.25 * q.wet * q.leaf); add('willow', 240, 0, 99, 'willowbark', [2, 3], LOOK.shrub, 10, 1.4, (q) => (q.lake < 1.12 && q.lake > 1.005 ? 1 : 0) + smooth(0.4, 0.8, q.wet) * (1 - q.forest) * 0.8); add('yarrow', 170, 9, 32, 'yarrow', [2, 4], LOOK.herb, 8, 1, (q) => q.meadow * (1 - q.wet) * 1.2 + 0.3 * q.hut); add('valerian', 100, 9, 31, 'valerian', [1, 2], LOOK.herb, 99, 1.1, (q) => smooth(0.25, 0.6, q.wet) * q.grass * (1 - q.bog)); add('moss', 200, 0, 99, 'moss', [2, 4], LOOK.pad, 20, 1, (q) => q.bog * 1.4 + 0.2 * smooth(0.5, 0.9, q.wet) * q.moss);
add('bilberry', 440, 15.2, 26.5, 'bilberry', [2, 5], LOOK.berry, 999, 1, (q) => q.forest * q.ever * (q.wet < 0.5 ? 1 : 0.4) * smooth(20, 45, q.h)); add('baneberry', 90, 16.5, 30, 'baneberry', [1, 3], LOOK.berry, 999, 1, (q) => q.forest * q.leaf * 1.4); add('lingon', 380, 24.5, 58, 'lingon', [2, 5], LOOK.berry, 999, 0.8, (q) => q.forest * q.ever * smooth(45, 90, q.h) + 0.4 * q.char); add('cloudberry', 140, 15.5, 24, 'cloudberry', [2, 4], LOOK.berry, 999, 0.8, (q) => q.bog * 1.4); add('hazelnut', 130, 25, 35, 'hazelnut', [2, 5], LOOK.shrub, 999, 1.6, (q) => q.leaf * (0.3 + q.forest * (1 - q.forest) * 3)); add('reedroot', 140, 0, 99, 'reedroot', [2, 4], LOOK.reed, 12, 1.2, (q) => (q.lake < 1.02 && q.lake > 0.985 ? 1.6 : 0) + (q.bog > 0.2 && q.bog < 0.6 ? 0.5 : 0)); add('ramson', 170, 4, 14.5, 'ramson', [3, 6], LOOK.herb, 5, 0.8, (q) => q.leaf * q.forest * (0.4 + q.wet)); add('lilyleaf', 90, 5.5, 20, 'lilyleaf', [2, 5], LOOK.herb, 6, 0.8, (q) => q.leaf * q.forest * (1 - q.wet * 0.6));
add('chanterelle', 190, 16, 33.5, 'chanterelle', [2, 5], LOOK.mush, 5, 1, (q) => q.forest * q.moss * 1.3 * q.old, true); add('falsechant', 100, 21, 36.5, 'falsechant', [2, 4], LOOK.mush, 6, 1, (q) => q.forest * q.ever * (0.3 + 0.7 * (1 - q.moss)), true); add('cep', 170, 21.5, 34, 'cep', [1, 3], LOOK.mush, 6, 1.5, (q) => q.forest * q.ever * 0.8, true); add('bitterbolete', 100, 17, 32, 'bitterbolete', [1, 3], LOOK.mush, 6, 1.5, (q) => q.forest * q.ever * 0.7, true); add('fieldmush', 140, 20, 33.5, 'fieldmush', [2, 5], LOOK.mush, 4, 1, (q) => q.meadow * (1 - q.wet) * 1.2, true); add('destroyer', 80, 22, 33, 'destroyer', [1, 3], LOOK.mush, 6, 1, (q) => q.leaf * (0.35 + q.forest) * 0.8 + 0.35 * q.meadow * q.leaf, true);
export const FLORA = F;
export const FID: Record<string, number> = {}; F.forEach((f, i) => { FID[f.id] = i; });

export class Flora {
  sp: Uint8Array; x: Float32Array; y: Float32Array; z: Float32Array; n = 0; private cells = new Map<number, number[]>(); picked = new Map<number, number>();
  constructor(public w: World, public wx: Weather, seed: number) {
    const cap = F.reduce((a, f) => a + f.n, 0); this.sp = new Uint8Array(cap); this.x = new Float32Array(cap); this.y = new Float32Array(cap); this.z = new Float32Array(cap); const t = w.terrain, b = w.biome;
    F.forEach((f, si) => { let got = 0; for (let k = 0; got < f.n && k < f.n * 90; k++) {
      let x = (hash2(k, si, seed + 41) * 2 - 1) * (HALF - 60), z = (hash2(k, si, seed + 42) * 2 - 1) * (HALF - 60); if (f.id === 'nettle' && k % 2) { const p = PLACES[Math.floor(hash2(k, 3, seed) * PLACES.length)]; if (!['cabin', 'camp', 'kilns', 'gate', 'pellcamp', 'plot', 'boathouse'].includes(p.id)) continue; const a = x, r = 9 + 22 * hash2(k, 5, seed); x = p.x + Math.cos(a) * r; z = p.z + Math.sin(a) * r; }
      const e = lakeE(x, z, t.noise); if (e < (f.id === 'reedroot' ? 0.97 : 1.004)) continue; const rv = t.riverAt(x, z); if (rv && rv.d < rv.s.w + 1.4) continue; const sl = t.slope(x, z); if (sl > 1) continue;
      let hut = 0; for (const p of PLACES) if (['cabin', 'camp', 'kilns', 'gate', 'pellcamp', 'plot', 'boathouse'].includes(p.id)) hut = Math.max(hut, smooth(42, 12, Math.hypot(p.x - x, p.z - z)) * smooth(5, 9, Math.hypot(p.x - x, p.z - z))); if (w.solids.zoneAt(x, t.height(x, z) + 1, z)) continue;
      const ci = b.idx(x, z) * 2, q: Site = { x, z, h: t.height(x, z), sl, forest: b.get('forest', x, z), wet: b.get('wet', x, z), leaf: b.leafy(x, z), grass: b.get('grass', x, z), moss: b.get('moss', x, z), meadow: b.meadow(x, z), char: b.char(x, z), bog: smooth(1.02, 0.85, bogE(x, z, t.noise)), lake: e, old: 0.35 + 0.65 * smooth(330, 160, Math.hypot(x + 320, z + 160)), ever: b.canopy[ci] / 255 > 0.15 ? 1 : 0.35, hut };
      if (hash2(k, si, seed + 43) > f.fit(q) || b.get('wear', x, z) > 0.4) continue; const i = this.n++; this.sp[i] = si; this.x[i] = x; this.z[i] = z; this.y[i] = q.h; const c = this.cell(x, z), a = this.cells.get(c); a ? a.push(i) : this.cells.set(c, [i]); got++;
    } });
  }
  private cell(x: number, z: number) { return Math.floor((z + HALF) / 16) * 128 + Math.floor((x + HALF) / 16); }
  /** Is there something here to pick today? */
  there(i: number, t: number): boolean {
    const f = F[this.sp[i]], day = t / 24, u = hash2(i, 9, 3); const p = this.picked.get(i); if (p !== undefined && t - p < f.again * 24) return false; if (day < f.from + u * 1.5 || day > f.to - u * 1.2) { if (f.id === 'nettle' && day >= 45) return this.wx.g('snow', t) < 0.25; return false; }
    if (f.wet) { const r = this.wx.fell(Math.max(0, t - 96), t).rain; if (u > 0.3 + clamp(r / 26) * 0.7) return false; } const sn = this.wx.g('snow', t); if (sn > 0.12 && (f.look === LOOK.berry || f.look === LOOK.herb || f.look === LOOK.pad || f.look === LOOK.feather || f.look === LOOK.grass)) return f.id === 'lingon' || f.id === 'drygrass' ? sn < 0.4 : false; if (sn > 0.45 && f.look === LOOK.deadfall) return u > 0.55; if (f.look === LOOK.reed && this.wx.g('ice', t) > 3) return false; if (f.id === 'drygrass') return this.wx.g('green', t) < 0.75 || this.wx.g('die', t) > 0.25 || this.wx.g('dry', t) > 0.35; return true;
  }
  near(x: number, z: number, r: number, t: number, fn: (i: number, d: number) => void) { for (let j = Math.floor((z - r + HALF) / 16); j <= Math.floor((z + r + HALF) / 16); j++) for (let i = Math.floor((x - r + HALF) / 16); i <= Math.floor((x + r + HALF) / 16); i++) { const a = this.cells.get(j * 128 + i); if (a) for (const q of a) { const d = Math.hypot(this.x[q] - x, this.z[q] - z); if (d < r && this.there(q, t)) fn(q, d); } } }
  pick(i: number, t: number) { this.picked.set(i, t); }
}
