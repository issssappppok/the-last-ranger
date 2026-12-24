import { clamp, damp, lerp, smooth, wrapPi } from '../core/math';
import { LIMIT, place } from '../world/layout';
import { bogE, lakeE } from '../world/terrain';
import type { Cave } from '../world/caves';
import type { Zone } from '../world/structures';
import type { World } from '../world/world';
import type { Ground } from '../world/biome';

export interface Input { mx: number; mz: number; run: boolean; crouch: boolean; jump: boolean; use: boolean; useDown: boolean; }
export const noInput = (): Input => ({ mx: 0, mz: 0, run: false, crouch: false, jump: false, use: false, useDown: false });
export interface Water { y: number; depth: number; flow: number; kind: 'river' | 'lake' | 'stream' | 'bog'; dx: number; dz: number; }
/** Where the water stands today. Stage and ice come from the weather, the dam can add to it. */
export class Hydro {
  river = 0.55; stream = 0.3; ice = 0; lake = 0; stones = true; constructor(public w: World) { const p = place('ford'); this.fx = p.x; this.fz = p.z; } fx: number; fz: number;
  set(stage: number, ice: number) { this.river = 0.16 + 0.55 * stage; this.stream = 0.07 + 0.3 * stage; this.ice = ice; this.lake = -1.02 * smooth(0.52, 0.24, stage) + 0.3 * smooth(1, 1.9, stage); }
  at(x: number, z: number): Water | null {
    const t = this.w.terrain, h = t.height(x, z), rv = t.riverAt(x, z); if (rv && rv.d < rv.s.w + 3.5) { const outlet = rv.i >= t.river.length, taper = outlet ? Math.min(1, (rv.i - t.river.length) / 40) : 1 - Math.max(0, (rv.i - t.river.length + 60) / 60), y = rv.s.bed + this.river * taper; if (y > h + 0.02 && y > 0.02) return { y, depth: y - h, flow: clamp(0.35 + rv.s.slope * 14) * (0.4 + this.river), kind: 'river', dx: rv.s.dx, dz: rv.s.dz }; }
    if (h < this.lake && lakeE(x, z, t.noise) < 1.12) return { y: this.lake, depth: this.lake - h, flow: 0, kind: 'lake', dx: 0, dz: 0 }; if (bogE(x, z, t.noise) < 1.02 && h < 6.2) return { y: 6.2, depth: 6.2 - h, flow: 0, kind: 'bog', dx: 0, dz: 0 };
    for (const s of t.streams) { let bd = 9, bi = -1; for (let q = 0; q < s.s.length; q += 3) { const d = Math.abs(s.s[q].x - x) + Math.abs(s.s[q].z - z); if (d < bd) { bd = d; bi = q; } } if (bi >= 0) { const p = s.s[bi], y = p.bed + this.stream; if (Math.hypot(p.x - x, p.z - z) < p.w + 1.2 && y > h + 0.02) return { y, depth: y - h, flow: clamp(0.3 + p.slope * 8), kind: 'stream', dx: p.dx, dz: p.dz }; } } return null;
  }
}
const SPEED: Partial<Record<Ground, number>> = { mud: 0.78, moss: 0.94, grass: 0.97, rock: 0.97, gravel: 0.98, water: 0.7, ice: 0.8, wood: 1.02 };
export interface Moving { pace: number; load: number; snow: number; shoes: boolean; tough: number; }
export type Say = (what: string, k?: number) => void;

export class Player {
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0; vx = 0; vz = 0; vy = 0; eye = 1.68; crouch = 0; ground: Ground = 'needles'; surf: 'wood' | 'stone' | 'earth' | null = null; onGround = true; wade = 0; water: Water | null = null; zone: Zone | null = null; cave: Cave | null = null; step = 0; stepSide = false; stamina = 1; speed = 0; running = false; down = 0; grade = 0; still = 0; cracked = 0; still0 = [0, 0]; noise = 0; swept = 0; bump = 0; fallY = 0; slipCd = 0;
  constructor(public w: World, public h: Hydro) {}
  put(x: number, z: number, yaw = this.yaw, y?: number) { this.x = x; this.z = z; this.yaw = yaw; this.y = y ?? this.w.terrain.height(x, z); this.vx = this.vz = this.vy = 0; this.still0 = [x, z]; const f = this.w.solids.floorAt(x, z, this.y + 0.3, 0.6); if (f && f.y > this.y) this.y = f.y; }
  floor(x: number, z: number, y: number): number { const c = this.w.caveAt(x, y + 0.4, z); let h = c ? c.at(x, z).y : this.w.terrain.height(x, z); const s = this.w.solids.floorAt(x, z, y); if (s && s.y > h) { h = s.y; this.surf = s.g; } else this.surf = c ? 'stone' : null; return h; }
  move(dt: number, i: Input, m: Moving, say: Say) {
    const w = this.w, T = w.terrain; this.down = Math.max(0, this.down - dt); this.slipCd = Math.max(0, this.slipCd - dt); this.crouch = damp(this.crouch, i.crouch || this.down > 0 ? 1 : 0, 9, dt); let mx = i.mx, mz = i.mz; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } if (this.down > 0) { mx = mz = 0; }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); const dirx = mx * c + mz * -s, dirz = mx * -s + mz * -c;
    const wd = this.water, dep = wd && !(this.surf) ? this.wade : 0; this.running = i.run && l > 0.3 && mz > -0.2 && this.stamina > 0.04 && this.crouch < 0.4 && dep < 0.55; const g = this.ground; let v = this.running ? 5.1 : 2.75; v *= lerp(1, 0.46, this.crouch); if (mz < 0) v *= 0.75; v *= m.pace * (SPEED[g] ?? 1) * lerp(1, 0.6, smooth(16, 42, m.load)); const sn = m.snow * (this.surf || this.cave || (this.zone && this.zone.roof > 0.9) ? 0 : 1) * (m.shoes ? 0.18 : 1); v *= 1 / (1 + 1.75 * sn); v *= lerp(1, 0.34, smooth(0.25, 1.1, dep));
    const hh = T.height(this.x, this.z), ahead = this.surf || this.cave ? hh : T.height(this.x + dirx * 1.2, this.z + dirz * 1.2); this.grade = l > 0.1 ? (ahead - hh) / 1.2 : 0; const up = Math.max(0, this.grade); v *= 1 / (1 + 1.5 * up * up + 0.7 * up) * (this.grade < -0.6 ? 0.82 : 1);
    const ac = this.onGround ? (g === 'ice' ? 2.2 : 10) : 1.4; this.vx = damp(this.vx, dirx * v, ac, dt); this.vz = damp(this.vz, dirz * v, ac, dt); if (dep > 0.3 && wd && wd.flow > 0) { const k = wd.flow * smooth(0.3, 1.1, dep) * 2.6; this.vx += wd.dx * k * dt * 2; this.vz += wd.dz * k * dt * 2; if (dep > 0.85 && wd.flow > 0.55) { this.swept += dt; if (this.swept > 1.1 && this.swept - dt <= 1.1) say('swept'); } } else this.swept = 0;
    const tired = this.running ? 0.052 * (1 + up * 2 + m.load / 45 + sn * 1.5) * m.tough : 0; this.stamina = clamp(this.stamina - tired * dt + (this.running ? 0 : l > 0.1 ? 0.05 : 0.11) * dt * (0.4 + 0.6 * m.pace)); if (i.jump && this.onGround && this.down <= 0 && dep < 0.7) { this.vy = 3.3 * Math.min(1, m.pace + 0.1); this.onGround = false; this.stamina = Math.max(0, this.stamina - 0.05); }
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt; const p = { x: nx, z: nz }, r = 0.32, cv = this.cave;
    if (cv) { const q = cv.at(p.x, p.z); if (q.depth > 0.6 && q.out > -0.38) { const d = Math.hypot(p.x - q.cx, p.z - q.cz) || 1, k = (q.r - 0.38) / d; p.x = q.cx + (p.x - q.cx) * k; p.z = q.cz + (p.z - q.cz) * k; } }
    else { w.trees.near(p.x, p.z, 2.2, (k) => { if (w.trees.flags[k] & 1) return; const R = Math.max(0.12, w.trees.radius(k) * 0.95) + r * 0.8, dx = p.x - w.trees.x[k], dz = p.z - w.trees.z[k], d = Math.hypot(dx, dz); if (d < R && d > 1e-4 && w.trees.sp[k] !== 7) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); } });
      w.trees.nearRocks(p.x, p.z, 3.4, (k) => { const o = w.trees.rocks, q = k * 6, R0 = o[q + 3]; if (R0 < 0.55) return; const top = o[q + 1] + R0 * o[q + 5]; if (this.y > top - 0.35) return; const R = R0 * 0.86 + r, dx = p.x - o[q], dz = p.z - o[q + 2], d = Math.hypot(dx, dz); if (d < R && d > 1e-4) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); } });
      w.trees.nearLogs(p.x, p.z, 3, (k) => { const [d, t] = w.trees.logDist(k, p.x, p.z), L = w.trees.logs, q = k * 7, R = L[q + 6], ly = lerp(L[q + 1], L[q + 4], t); if (R < 0.2 || d > R + r * 0.7 || this.y > ly + R - 0.3) return; const cx = lerp(L[q], L[q + 3], t), cz = lerp(L[q + 2], L[q + 5], t), dx = p.x - cx, dz = p.z - cz, dd = Math.hypot(dx, dz) || 1; p.x = cx + dx / dd * (R + r * 0.7); p.z = cz + dz / dd * (R + r * 0.7); }); }
    if (w.solids.push(p, this.y + 0.35, this.y + 1.6, r)) this.bump = 1; else this.bump = 0; p.x = clamp(p.x, -LIMIT, LIMIT); p.z = clamp(p.z, -LIMIT, LIMIT);
    let fy = this.floor(p.x, p.z, this.y); if (this.onGround && fy - this.y > 0.9 && !cv) { p.x = this.x; p.z = this.z; this.vx *= 0.2; this.vz *= 0.2; fy = this.floor(p.x, p.z, this.y); }
    if (!this.surf && !cv) { const sl = T.slope(p.x, p.z); if (sl > 1.25 && this.onGround) { const n = T.normal(p.x, p.z), k = (sl - 1.1) * 5.5 * dt; p.x += n[0] * k; p.z += n[2] * k; fy = this.floor(p.x, p.z, this.y); if (up > 0.2 && this.slipCd <= 0) { this.slipCd = 2; say('scree'); } } }
    const dx = p.x - this.x, dz = p.z - this.z; this.x = p.x; this.z = p.z; const moved = Math.hypot(dx, dz); this.speed = damp(this.speed, moved / dt, 12, dt);
    // water and ice
    const wt = cv || this.surf ? (this.surf === 'wood' ? null : cv ? null : this.h.at(this.x, this.z)) : this.h.at(this.x, this.z); let solid: number | null = null; if (wt && (wt.kind === 'lake' || wt.kind === 'bog') && this.h.ice > 2) { if (this.h.ice >= 7 || this.y < wt.y - 0.5) solid = this.y < wt.y - 0.5 ? null : wt.y; else { this.cracked += dt * (0.25 + moved / dt * 0.12) * (7 - this.h.ice); if (this.cracked > 2 && this.cracked - dt * 0.4 <= 2) say('ice_creak'); if (this.cracked < 5) solid = wt.y; else { say('ice_break'); this.cracked = 0; this.y = Math.min(this.y, wt.y - 0.62); this.vx *= 0.1; this.vz *= 0.1; } } } else this.cracked = Math.max(0, this.cracked - dt * 0.3);
    if (solid !== null && fy < solid) fy = solid; const stones = this.h.stones && wt?.kind === 'river' && Math.hypot(this.x - this.h.fx, this.z - this.h.fz) < 13 && Math.abs((this.x - this.h.fx) * wt.dx + (this.z - this.h.fz) * wt.dz) < 1.6; if (stones && fy < wt!.y - 0.05) fy = Math.max(fy, Math.min(wt!.y, this.w.terrain.height(this.x, this.z) + 0.72)); this.water = wt; this.wade = wt && solid === null ? Math.max(0, wt.y - Math.max(fy, this.y)) : 0; const float = this.wade > 1.32 ? wt!.y - 1.32 : null;
    if (this.onGround) { this.fallY = this.y; if (this.y - fy > 0.75) { this.onGround = false; this.vy = 0; this.fallY = this.y; } else this.y = damp(this.y, Math.max(fy, float ?? -1e9), 18, dt); } else { if (this.vy > 0) this.fallY = Math.max(this.fallY, this.y); this.vy -= 9.8 * dt; this.y += this.vy * dt; if (float !== null && this.y < float) { this.y = float; this.vy = 0; this.onGround = true; } if (this.y <= fy) { const drop = this.fallY - fy; this.y = fy; this.onGround = true; this.vy = 0; if (drop > 0.4) say('land', drop); this.fallY = fy; } }
    this.zone = w.solids.zoneAt(this.x, this.y + 0.9, this.z); this.cave = w.caveAt(this.x, this.y + 0.4, this.z); this.ground = solid !== null && this.y > wt!.y - 0.3 ? 'ice' : this.wade > 0.12 ? 'water' : this.surf === 'wood' ? 'wood' : this.surf === 'stone' || this.cave ? 'stone' : m.snow > 0.03 && !(this.zone && this.zone.roof > 0.8) ? 'snow' : w.biome.ground(this.x, this.z);
    const stride = this.running ? 1.32 : lerp(0.78, 0.6, this.crouch); if (this.onGround) this.step += moved / stride; if (Math.floor(this.step) !== Math.floor(this.step - moved / stride) && moved > 0) { this.stepSide = !this.stepSide; say('step', this.running ? 1 : this.crouch > 0.5 ? 0.3 : 0.6); }
    const loud: Partial<Record<Ground, number>> = { snow: 0.6, leaf: 1.15, gravel: 1.2, needles: 0.6, moss: 0.4, grass: 0.55, mud: 0.7, wood: 0.9, water: 1.3, ice: 0.8 }; this.noise = damp(this.noise, clamp(this.speed / 5.2) * (loud[this.ground] ?? 0.8) * lerp(1, 0.35, this.crouch), 5, dt); const sx = this.x - this.still0[0], sz = this.z - this.still0[1]; if (sx * sx + sz * sz > 0.6) { this.still0 = [this.x, this.z]; this.still = 0; } else this.still += dt; this.eye = lerp(1.68, 1.02, this.crouch) - (this.down > 0 ? 0.55 * smooth(0, 0.7, this.down) : 0);
  }
  /** How much this person is limping. */
  lame(B: { has(id: 'sprain'): { sev: number; splint: boolean } | null }) { const i = B.has('sprain'); return i ? i.sev * (i.splint ? 0.4 : 1) : 0; }
  look(dx: number, dy: number) { this.yaw = wrapPi(this.yaw - dx); this.pitch = clamp(this.pitch - dy, -1.5, 1.45); }
  save() { return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, stamina: this.stamina }; }
}
