import { Rng } from '../core/rng';
import { clamp, lerp } from '../core/math';
import { SPECIES, Sp } from '../world/trees';
import { Geo } from './geo';
import { TL } from './textures';

export interface TreeVar { sp: Sp; seed: number; hw: number; h: number; }
export const VARS: TreeVar[] = [];
const VAR_OF: number[][] = [];
([[Sp.Spruce, 3, 4.6], [Sp.Pine, 2, 4.8], [Sp.Birch, 2, 3.9], [Sp.Beech, 2, 7.4], [Sp.Alder, 1, 3.4], [Sp.Snag, 2, 2.6], [Sp.Burnt, 1, 2.2], [Sp.Young, 1, 1.7], [Sp.BogPine, 1, 1.9]] as [Sp, number, number][]).forEach(([sp, n, hw]) => { VAR_OF[sp] = []; for (let i = 0; i < n; i++) { VAR_OF[sp].push(VARS.length); VARS.push({ sp, seed: sp * 31 + i * 7 + 5, hw, h: SPECIES[sp].h * 1.05 }); } });
export const variantOf = (sp: number, i: number) => { const v = VAR_OF[sp]; return v[v.length === 1 ? 0 : (i * 7919 >>> 3) % v.length]; };

function trunk(g: Geo, r: Rng, H: number, rad: number, layer: number, seg: number, rows: number, wob: number, top = 0.03, flare = 1.7, us = 2) {
  const pts: number[][] = [], rs: number[] = []; const ph = r.range(0, 6.28), pw = r.range(0, 6.28);
  for (let k = 0; k <= rows; k++) { const t = Math.pow(k / rows, 1.25), y = t * H; pts.push([Math.sin(t * 3 + ph) * wob * t, y - 0.25 * (k === 0 ? 1 : 0), Math.cos(t * 2.4 + pw) * wob * t]); rs.push(lerp(rad, rad * top, Math.pow(t, 0.9)) * (1 + (flare - 1) * Math.exp(-y * 1.7))); if (k === 0 && rows > 4 && seg >= 12) for (const y of [0.14, 0.36, 0.7, 1.15]) { const q = y / H; pts.push([Math.sin(q * 3 + ph) * wob * q, y, Math.cos(q * 2.4 + pw) * wob * q]); rs.push(rad * (1 + (flare - 1) * Math.exp(-y * 1.7))); } else if (k === 0 && rows > 4) { pts.push([Math.sin(ph) * wob * 0.42 / H, 0.42, 0]); rs.push(rad * (1 + (flare - 1) * 0.42)); } }
  const v0 = g.count; g.tube(pts, rs, seg, layer, us, 2.6, null, 1);
  // no stem is a pipe: roots run into the ground, and higher up it swells and hollows a little
  if (seg >= 12) { const N = 4 + (Math.floor(ph * 7) % 3), wave = (a: number, y: number) => 0.5 * (flare - 0.75) * Math.exp(-Math.max(y, 0) * 2.3) * (Math.pow(0.5 + 0.5 * Math.cos(N * a + ph + 0.7 * Math.sin(a + pw)), 1.6) - 0.38) + 0.035 * Math.sin(2 * a + y * 0.7 + pw) + 0.02 * Math.sin(5 * a - y * 1.9 + ph);
    for (let q = v0; q < g.count; q++) { const x = g.p[q * 3], y = g.p[q * 3 + 1], z = g.p[q * 3 + 2], t = Math.max(y, 0) / H, cx = Math.sin(t * 3 + ph) * wob * t, cz = Math.cos(t * 2.4 + pw) * wob * t, a = Math.atan2(z - cz, x - cx), w = wave(a, y), d = (wave(a + 0.02, y) - wave(a - 0.02, y)) / 0.04 / (1 + w); g.p[q * 3] = cx + (x - cx) * (1 + w); g.p[q * 3 + 2] = cz + (z - cz) * (1 + w); const nx = g.n[q * 3] + Math.sin(a) * d, ny = g.n[q * 3 + 1], nz = g.n[q * 3 + 2] - Math.cos(a) * d, l = Math.hypot(nx, ny, nz); g.n[q * 3] = nx / l; g.n[q * 3 + 1] = ny / l; g.n[q * 3 + 2] = nz / l; } }
  return (y: number) => { const t = clamp(y / H); return [Math.sin(t * 3 + ph) * wob * t, Math.cos(t * 2.4 + pw) * wob * t]; };
}
/** Conifer bough: two sagging half-planes meeting at the stem, and the small branches that hang under it, which is most of what is seen from the ground. */
function bough(g: Geo, ox: number, oy: number, oz: number, a: number, pitch: number, L: number, W: number, seg: number, sag: number, layer: number, ao: number, cy: number, hang = 0, fork = 0) {
  const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, cp = Math.cos(pitch), sp = Math.sin(pitch); const nrm = (px: number, py: number, pz: number) => { const nx = px * 0.55, ny = (py - cy) * 0.12 + 1.15 * Math.hypot(px, pz) * 0.55 + 0.35, nz = pz * 0.55, q = Math.hypot(nx, ny, nz) || 1; return [nx / q, ny / q, nz / q]; };
  for (const s of hang > 0 ? [-1, 1, 0] : [-1, 1]) {
    const row: number[][] = [];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, l = L * t, y = oy + sp * l - sag * L * t * t + 0.1 * L * t * t * t, x = ox + dx * cp * l, z = oz + dz * cp * l, w = W * (fork ? 0.24 : 0.5); const n0 = nrm(x, y, z), f = 0.25 + 0.75 * t, i0 = g.v(x, y, z, n0[0], n0[1], n0[2], t, 0.5, layer, f * 0.6, ao * (0.45 + 0.55 * t));
      if (s) { const ex = x + sx * w * s, ez = z + sz * w * s, ey = y - w * 0.42, n1 = nrm(ex, ey, ez); row.push([i0, g.v(ex, ey, ez, n1[0], n1[1], n1[2], t, 0.5 + s * 0.5, layer, f, ao * (0.5 + 0.5 * t))]); }
      else { const d = hang * (0.55 + 0.45 * Math.sin(Math.PI * (0.15 + 0.7 * t))), q = Math.hypot(dx, 0.22, dz); row.push([i0, g.v(x + dx * d * 0.12 + sx * d * 0.1, y - d, z + dz * d * 0.12 + sz * d * 0.1, dx / q, 0.22 / q, dz / q, t, 0.03, layer, f, ao * (0.3 + 0.42 * t))]); }
    }
    for (let k = 0; k < seg; k++) s > 0 ? g.quad(row[k][0], row[k + 1][0], row[k + 1][1], row[k][1]) : g.quad(row[k][0], row[k][1], row[k + 1][1], row[k + 1][0]);
  }
  // the same pattern once more, smaller: every bough carries boughs, each hanging and twisting a little differently
  for (let k = 0; k < fork; k++) for (const s of [-1, 1]) {
    const h = Math.sin(a * 91.7 + k * 37.1 + s * 11.3 + oy * 53.9) * 43758.5, u = h - Math.floor(h), h2 = u * 97.3, w2 = h2 - Math.floor(h2), t = (k + 0.25 + 0.5 * u) / fork * 0.86 + 0.08, l0 = L * t, x = ox + dx * cp * l0, y = oy + sp * l0 - sag * L * t * t + 0.1 * L * t * t * t, z = oz + dz * cp * l0;
    const b = a + s * (1.02 - 0.42 * t + 0.4 * (u - 0.5)), l = W * (0.5 + 0.24 * w2) * (0.62 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.92))) * 1.05, bw = l * 0.42, bx = Math.cos(b), bz = Math.sin(b), dp = -0.2 - 0.5 * w2 * (1 - 0.5 * t) + pitch * 0.4, cd = Math.cos(dp), sd = Math.sin(dp), roll = s * (0.25 + 0.6 * (u - 0.35)), wy = Math.sin(roll) * bw, wx = -bz * Math.cos(roll) * bw, wz = bx * Math.cos(roll) * bw;
    const id: number[] = []; for (const [p, q] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { const X = x + bx * cd * l * p + wx * q, Y = y + sd * l * p + wy * q, Z = z + bz * cd * l * p + wz * q, n = nrm(X, Y, Z); id.push(g.v(X, Y, Z, n[0], n[1], n[2], p, 0.5 + 0.5 * q, layer, 0.35 + 0.65 * Math.max(t, p), ao * (0.55 + 0.45 * Math.max(t * 0.8, p)))); }
    g.quad(id[0], id[1], id[2], id[3]);
  }
}
/** Free card with a rounded normal, lit from above: the under side of a clump is darker than its top. */
function card(g: Geo, r: Rng, x: number, y: number, z: number, size: number, layer: number, c: number[], ao: number, flat = 0.35, under = 0.62) {
  const a = r.range(0, 6.283), e = Math.asin(r.range(-1, 1)) * (1 - flat) + 0.5 * flat, ux = Math.cos(a), uz = Math.sin(a), vx = -Math.sin(a) * Math.sin(e), vy = Math.cos(e), vz = Math.cos(a) * Math.sin(e), h = size / 2, id: number[] = [], sg = vy < 0 ? -1 : 1;
  for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = x + (ux * p + vx * q) * h, Y = y + vy * q * h, Z = z + (uz * p + vz * q) * h; const nx = X - c[0], ny = (Y - c[1]) * 0.9 + 0.7, nz = Z - c[2], l = Math.hypot(nx, ny, nz) || 1; id.push(g.v(X, Y, Z, nx / l, ny / l, nz / l, p * 0.5 + 0.5, q * 0.5 + 0.5, layer, 0.7 + 0.3 * q, ao * (q * sg > 0 ? 1 : under))); }
  g.quad(id[0], id[1], id[2], id[3]);
}
function limb(g: Geo, r: Rng, x: number, y: number, z: number, a: number, pitch: number, L: number, R: number, layer: number, seg = 4, rows = 3, up = 0.25) {
  const pts = [[x, y, z]], rs = [R]; let p = pitch, q = a; for (let k = 1; k <= rows; k++) { const s = L / rows; const o = pts[k - 1]; pts.push([o[0] + Math.cos(q) * Math.cos(p) * s, o[1] + Math.sin(p) * s, o[2] + Math.sin(q) * Math.cos(p) * s]); p += up / rows + r.range(-0.12, 0.12); q += r.range(-0.25, 0.25); rs.push(R * (1 - 0.8 * k / rows)); }
  g.tube(pts, rs, seg, layer, 1, 2, rs.map((_, k) => 0.12 * k / rows), 0.9); return pts;
}

/** Both levels of detail grow from the same random numbers, so a tree keeps its shape when it changes level. */
export function buildTree(v: TreeVar, lod: 0 | 1, /** boughs that carry boughs: twice the picture for twice the work */ fine = true): Geo {
  const g = new Geo(), r = new Rng(v.seed), S = SPECIES[v.sp], H = S.h, hi = lod === 0;
  switch (v.sp) {
    case Sp.Spruce: case Sp.Young: {
      const young = v.sp === Sp.Young, at = trunk(g, r, H, S.r, TL.spruceBark, hi ? (young ? 5 : 14) : 5, hi ? (young ? 4 : 9) : 3, young ? 0.03 : 0.22);
      const y0 = young ? 0.25 : H * r.range(0.11, 0.2), n = young ? 12 : 34, crown = S.crown * (young ? 1.15 : r.range(1.04, 1.24)), gap = r.range(0, 1);
      for (let k = 0; k < n; k++) {
        const t = clamp((k + r.range(-0.35, 0.35)) / n), y = y0 + (H - y0) * Math.pow(t, 0.92), [cx, cz] = at(y);
        let R = crown * Math.pow(1 - t, 0.78) * r.range(0.7, 1.12) * (t < 0.14 ? 0.7 + t * 2.1 : 1) + (young ? 0.12 : 0.3 + 0.14 * Math.sin(3.1 * t)); if (!young && Math.abs(t - gap * 0.6) < 0.045) R *= 0.7;
        const m = t > 0.88 ? 4 : 5, a0 = r.range(0, 6.28), pitch = lerp(-0.3, 0.5, Math.pow(t, 1.7)), sag = lerp(0.34, 0.02, t), show = hi || k % 2 === 0 || t > 0.86;
        for (let b = 0; b < m; b++) { const L = R * r.range(0.78, 1.18), a = a0 + b / m * 6.283 + r.range(-0.28, 0.28), dy = r.range(-0.36, 0.36) * (young ? 0.2 : 1), dp = r.range(-0.14, 0.14) + (t > 0.55 ? r.range(-0.2, 0.3) * (t - 0.55) * 2 : 0); if (show) bough(g, cx, y + dy, cz, a, pitch + dp, L * (hi ? 1 : 1.04), L * (hi ? 0.68 : 0.88) * (1 - 0.2 * t), hi && !young && t < 0.8 ? 2 : 1, sag, TL.spruce, 0.6 + 0.4 * t, y, Math.max(L * 0.34 * (1 - 0.4 * t), (H - y0) / n * (t > 0.95 ? 0.7 : 1.15)) * (hi ? 1 : 1.45), hi && fine ? (young ? 3 : t < 0.72 ? 4 : 3) : 0); }
      }
      if (hi && !young) for (let k = 0; k < 12; k++) { const y = r.range(1.6, y0 + 1), a = r.range(0, 6.28), [cx, cz] = at(y); bough(g, cx, y, cz, a, r.range(-0.4, -0.05), r.range(0.7, 1.9), r.range(0.5, 1.1), 1, 0.16, TL.twig, 0.85, y); }
      const [tx, tz] = at(H); for (let b = 0; b < 3; b++) bough(g, tx, H - (young ? 0.35 : 0.9), tz, b * 2.09, 1.32, young ? 0.5 : 1.35, young ? 0.22 : 0.46, 1, 0, TL.spruce, 1, H); break;
    }
    case Sp.Pine: case Sp.BogPine: {
      // open flat-topped clouds of needles at the ends of rising limbs, with sky between them
      const bog = v.sp === Sp.BogPine, at = trunk(g, r, H, S.r, TL.pineBark, hi ? (bog ? 6 : 14) : 5, hi ? 9 : 4, bog ? 0.55 : 0.5, 0.2, 1.45), c0 = bog ? 0.34 : r.range(0.5, 0.6), n = bog ? 11 : 16;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, y = H * lerp(c0, 0.97, t), [cx, cz] = at(y), a = k * 2.4 + r.range(-0.4, 0.4), L = S.crown * (bog ? 1 : 1.16) * (0.42 + 0.75 * Math.sin(Math.PI * clamp(0.2 + t * 0.78))) * r.range(0.72, 1.12);
        const g2 = hi ? g : new Geo(), p = limb(g2, r, cx, y - L * 0.2, cz, a, r.range(0.05, 0.5), L, S.r * 0.3 * (1.2 - t * 0.7), t > 0.35 || !bog ? TL.pineBark : TL.deadBark, 4, 3, 0.35); if (!hi) g.tube([p[0], p[2], p[3]], [S.r * 0.3 * (1.2 - t * 0.7), S.r * 0.16, 0.012], 3, TL.pineBark, 1, 2, [0, 0.06, 0.12], 0.9);
        const puffs = bog ? 1 : 2, rad = bog ? 0.42 : 0.92;
        for (let q = 0; q < puffs; q++) {
          const e = p[p.length - 1 - q], ox = q ? r.gauss() * rad * 0.5 : 0, oz = q ? r.gauss() * rad * 0.5 : 0, w = rad * (q ? 0.8 : 1) * r.range(0.85, 1.2), c = [e[0] + ox, e[1] - w * 0.55, e[2] + oz], m = bog ? 7 : 9;
          for (let b = 0; b < m; b++) { const u = r.range(0, 6.283), d = Math.sqrt(r.next()) * w, X = c[0] + Math.cos(u) * d, Z = c[2] + Math.sin(u) * d, Y = e[1] + (0.34 * (1 - (d / w) ** 2) + r.range(-0.2, 0.16)) * w, sz = (bog ? 0.62 : 1.2) * r.range(0.8, 1.25), st = r.fork(); if (hi || b % 3 === 0) card(g, st, X, Y, Z, sz * (hi ? 1 : 1.62), TL.pine, c, (0.62 + 0.38 * t) * (0.72 + 0.28 * d / w), 0.62, 0.5); }
        }
      }
      const [tx, tz] = at(H), c = [tx, H - (bog ? 0.7 : 1.6), tz]; for (let q = 0; q < 10; q++) { const x = tx + r.range(-0.9, 0.9) * (bog ? 0.4 : 1), y = H - r.range(0.05, 1.1) * (bog ? 0.4 : 1), z = tz + r.range(-0.9, 0.9) * (bog ? 0.4 : 1), sz = (bog ? 0.6 : 1.25) * r.range(0.85, 1.2), st = r.fork(); if (hi || q % 3 === 0) card(g, st, x, y, z, sz * (hi ? 1 : 1.5), TL.pine, c, 1, 0.6, 0.55); }
      if (hi && !bog) for (let k = 0; k < 7; k++) { const y = r.range(H * 0.18, H * c0), [cx, cz] = at(y); limb(g, r, cx, y, cz, r.range(0, 6.28), r.range(-0.2, 0.3), r.range(0.5, 1.7), 0.05, TL.deadBark, 3, 2, 0); } break;
    }
    case Sp.Birch: case Sp.Alder: case Sp.Beech: {
      const be = v.sp === Sp.Beech, al = v.sp === Sp.Alder, bark = be ? TL.beechBark : al ? TL.spruceBark : TL.birchBark, leaf = be ? TL.beech : al ? TL.alder : TL.birch, stems = al ? 4 : 1; const cy = H * (be ? 0.62 : 0.66), rx = S.crown * (be ? 1.02 : 0.98), ry = H * (be ? 0.36 : al ? 0.42 : 0.33);
      const ends: number[][] = [], skip = new Geo();
      for (let q = 0; q < stems; q++) {
        const h = be ? H * 0.42 : al ? H * r.range(0.62, 0.9) : H * 0.93, g2 = new Geo(), at = trunk(g2, r, h, S.r * (al ? r.range(0.6, 1) : 1), bark, hi ? (be ? 18 : al ? 8 : 12) : 4, hi ? 7 : 3, al ? 1.1 : be ? 0.35 : 0.55, be ? 0.62 : 0.14, be ? 1.8 : 1.6, be ? 3 : 1); const ox = al ? r.range(-0.7, 0.7) : 0, oz = al ? r.range(-0.7, 0.7) : 0;
        for (let k = 0; k < g2.p.length; k += 3) { g2.p[k] += ox; g2.p[k + 2] += oz; } g.add(g2);
        const L = be ? 8 : al ? 4 : 13;
        for (let k = 0; k < L; k++) { const t = be ? r.range(0.72, 1) : (k + 0.5) / L, y = be ? h * t : lerp(al ? 0.3 : 0.32, 0.98, t) * h, [cx, cz] = at(y), a = k * 2.4 + r.range(-0.5, 0.5), len = be ? r.range(5, 8.5) : (al ? 1.7 : 2.7) * (1.15 - 0.6 * t), R = be ? S.r * r.range(0.32, 0.5) : S.r * 0.36 * (1.1 - 0.6 * t), rows = be ? 4 : 3, p = limb(hi ? g : skip, r, cx + ox, y, cz + oz, a, be ? r.range(0.45, 1.1) : r.range(0.35, 0.8), len, R, bark, hi && be ? 6 : 3, rows, be ? -0.1 : -0.35); ends.push(...p.slice(1)); if (!hi && (be || k % 2 === 0)) g.tube([p[0], p[rows - 1], p[rows]], [R, R * 0.5, 0.012], 3, bark, 1, 2, [0, 0.06, 0.12], 0.9);
          if (be) for (let b = 0; b < 3; b++) { const o = p[1 + b]; const w = limb(hi ? g : skip, r, o[0], o[1], o[2], a + r.pick([-1, 1]) * r.range(0.5, 1.1), r.range(0, 0.7), len * 0.45, S.r * 0.12, bark, 3, 2, 0); ends.push(...w.slice(1)); if (hi) for (let e = 0; e < 4; e++) { const f = r.fork(), m = w[1 + (e >> 1)]; limb(g, f, m[0], m[1], m[2], f.range(0, 6.28), f.range(-0.2, 0.8), len * 0.24, S.r * 0.05, bark, 3, 2, 0); } else for (let e = 0; e < 4; e++) r.fork(); } }
      }
      const n = be ? 190 : al ? 60 : 96, sz = be ? 1.95 : al ? 1.35 : 1.38, c = [0, cy - ry * 0.25, 0], th = be ? 3 : 2.6;
      for (let k = 0; k < n; k++) {
        let x, y, z; if (k < n * 0.66) { const e = r.pick(ends); x = e[0] + r.gauss() * sz * 0.3; y = e[1] + r.gauss() * sz * 0.28; z = e[2] + r.gauss() * sz * 0.3; } else { const a = r.range(0, 6.283), u = r.range(-0.85, 1), q = Math.sqrt(1 - u * u * 0.98) * r.range(0.62, 1); x = Math.cos(a) * rx * q; y = cy + u * ry; z = Math.sin(a) * rx * q; }
        const dep = clamp(Math.hypot(x / rx, (y - cy) / ry, z / rx)), s1 = r.range(0.78, 1.25), st = r.fork(); if (hi || k % th < 1) card(g, st, x, y - (be ? 0 : 0.3), z, sz * s1 * (hi ? 1 : 1.5), leaf, c, 0.4 + 0.6 * dep * (0.6 + 0.4 * clamp((y - cy) / ry * 0.5 + 0.5)), be ? 0.7 : 0.15, 0.66);
      } break;
    }
    default: {
      const burnt = v.sp === Sp.Burnt, bark = burnt ? TL.burntBark : TL.deadBark, h = H * r.range(0.86, 1), at = trunk(g, r, h, S.r, bark, hi ? 13 : 5, hi ? 7 : 3, burnt ? 0.3 : 0.4, r.range(0.25, 0.5), 1.6);
      const n = hi ? (burnt ? 9 : 15) : 5; for (let k = 0; k < n; k++) { const y = h * r.range(0.25, 0.97), [cx, cz] = at(y); limb(g, r, cx, y, cz, r.range(0, 6.28), r.range(-0.3, 0.5), r.range(0.4, burnt ? 1.3 : 2.3) * (1.2 - y / h * 0.7), S.r * 0.2, bark, 3, 2, 0); }
      if (!burnt) for (let k = 0; k < (hi ? 13 : 5); k++) { const y = h * r.range(0.3, 0.95), [cx, cz] = at(y); bough(g, cx, y, cz, r.range(0, 6.28), r.range(-0.3, 0.3), r.range(1, 2.3), r.range(0.8, 1.6), 1, 0.12, TL.twig, 0.9, y); }
    }
  }
  return g;
}
