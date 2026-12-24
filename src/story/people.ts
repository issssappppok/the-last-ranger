import { angTurn, clamp, damp, smooth, yawTo } from '../core/math';
import { sunTimes } from '../core/cal';
import { place } from '../world/layout';
import { Foot } from '../sim/tracks';
import type { Game } from '../game';

/** Everybody who walks. They keep hours, leave prints, and are somewhere even when nobody looks. */
export type Who = 'wick' | 'pell' | 'brandt' | 'ida';
export type PPose = 'stand' | 'sit' | 'crouch' | 'lie' | 'lean' | 'work' | 'dragged';
export interface Person { id: Who; x: number; y: number; z: number; yaw: number; v: number; phase: number; pose: PPose; here: boolean; at: string; to: number[] | null; path: number[][] | null; face: number | null; lamp: boolean; look: number; talk: number; near: boolean; carry: string; lame: number; hidden: boolean; }
const person = (id: Who): Person => ({ id, x: 0, y: 0, z: 0, yaw: 0, v: 0, phase: 0, pose: 'stand', here: false, at: '', to: null, path: null, face: null, lamp: false, look: 0, talk: 0, near: false, carry: '', lame: id === 'wick' ? 0.3 : 0, hidden: false });
interface Aim { at: string; p: number[]; pose: PPose; face?: number; lamp?: boolean; hidden?: boolean; carry?: string; }
const SPEED: Record<Who, number> = { wick: 1.05, pell: 1.45, brandt: 1.2, ida: 0.6 };
const FOOT: Record<Who, Foot> = { wick: Foot.BootDrag, pell: Foot.BootOld, brandt: Foot.Boot, ida: Foot.BootSmall };

export class People {
  l: Record<Who, Person> = { wick: person('wick'), pell: person('pell'), brandt: person('brandt'), ida: person('ida') }; hold: Partial<Record<Who, number>> = {};
  constructor(public g: Game) {}
  get list() { return Object.values(this.l); }
  private pt(s: string, p: string) { return this.g.w.solids.pt(s, p); }
  private pl(id: string, dx = 0, dz = 0) { const p = place(id); return [p.x + dx, 0, p.z + dz]; }
  /** Where somebody means to be at a given hour. Null: not in the valley. */
  aim(id: Who, t: number): Aim | null {
    const g = this.g, s = g.story, day = Math.floor(t / 24), h = t % 24, d = day % 5 + 1, m = Math.floor(day / 5) % 12, st = sunTimes(t);
    if (id === 'wick') {
      if (s.has('wick_gone')) return null; if (s.has('wick_tower')) return null;
      const fear = s.f.fire_help_wick && g.fire.big; if (fear) return { at: 'line', p: this.pl('field', -40, -78), pose: 'work' };
      if ((m === 5 && d === 4 && h > 17) || (m === 5 && d === 5 && h < 7)) { const q = this.pt('queen', 'hollow'); return { at: 'vigil', p: [q[0] + 2.2, 0, q[2] + 1.4], pose: 'sit', lamp: true, face: 0.9 }; }
      if (m === 7 && d === 3 && h > 13 && h < 19) return { at: 'shore', p: this.pl('coat', 6, -1), pose: 'stand', face: -1.4 };
      if ((m === 8 || m === 9 || m === 10) && d === 4 && h > 9 && h < 15 && g.wx.ice > 7) return { at: 'island', p: this.pl('island', 2.6, 2.2), pose: 'stand', face: 0.5 };
      if (d === 4 && (h > 21.6 || h < 0) && h < 23.4) return { at: 'lakelamp', p: this.pl('coat', 2, -14), pose: 'stand', lamp: true, face: -1.4 };
      if (s.f.wick_visit !== undefined && t > s.f.wick_visit && t < s.f.wick_visit + 2.2) { const q = this.pt('cabin', 'step'); return { at: 'visit', p: [q[0], 0, q[2]], pose: 'stand' }; }
      if (h >= 6 && h < 9) { const q = this.pt('kilns', h < 7.4 ? 'hives' : 'garden'); return { at: 'garden', p: [q[0] + 0.9, 0, q[2] + 0.7], pose: 'work' }; }
      if (day === 6 && h >= 12.4 && h < 15.8) { const q = this.pt('fordshelter', 'sleep'); return { at: 'shelter', p: [q[0], 0, q[2]], pose: 'sit' }; }
      const storm = g.wx.rain > 3 || g.wx.kind === 'blizzard'; if (h >= 9 && h < 16 && !storm) { const r = [['nave', 'saltlog', 'ford'], ['nave', 'ford', 'lakepath'], ['nave', 'plot', 'soakpath'], ['nave', 'saltlog', 'lakepath'], ['nave', 'ford', 'queenpath']][d - 1], k = r[Math.min(2, Math.floor((h - 9) / 2.4))]; const P: Record<string, number[]> = { nave: this.pl('nave', 5, 4), saltlog: this.pl('saltlog', 2, 1), ford: this.pl('ford', -14, 6), lakepath: [30, 0, 285], plot: this.pl('plot', 2, -2), soakpath: [-400, 0, 258], queenpath: [36, 0, -80] }; return { at: k, p: P[k], pose: 'work' }; }
      if (h >= 16 && h < 20.4 || (h >= 9 && h < 16 && storm)) { const q = this.pt('kilns', 'bench'); return { at: 'bench', p: [q[0], q[1] - 0.45, q[2]], pose: 'sit', face: place('kilns').yaw + 3.14 }; }
      if ((d === 2 || d === 5) && h >= 20.4 && h < 21.6) { const q = this.pt('kilns', 'receiver'); return { at: 'kiln', p: [q[0], q[1] - 0.9, q[2]], pose: 'sit', hidden: true }; }
      const q = this.pt('kilns', 'hut'); return { at: 'bed', p: q, pose: 'lie', hidden: true, lamp: h > 20 && h < 22.5 };
    }
    if (id === 'pell') {
      if (s.f.pell_out || s.has('pell_taken') || s.has('pell_dead')) return null; const winter = m === 8 || m === 9 || m === 10; if (!(d === 2 || (d === 4 && !winter)) || day < 6) return null; if (s.has('pell_quit') && !(s.f.pell_visit && day === s.f.pell_visit)) return null; if (h < st.rise - 2 || h > st.set + 3.2) return null; if (g.fire.big && !s.f.fire_help_pell) return null; if (s.f.fire_help_pell && g.fire.big) return { at: 'line', p: this.pl('field', 34, -84), pose: 'work' };
      const A = s.line('A'), B = s.line('B'); if (h < st.rise + 2.4) { const k = clamp(Math.floor((h - st.rise + 0.6) / 3 * A.length), 0, A.length - 1); return { at: 'lineA', p: [A[k][0], 0, A[k][1]], pose: 'crouch' }; } if (h < st.set - 1.6) { const q = this.pt('pellcamp', 'stand'); return { at: 'camp', p: [q[0], 0, q[2]], pose: 'sit', face: place('pellcamp').yaw }; } if (h < st.set + 1.2) { const k = clamp(Math.floor((h - st.set + 1.6) / 2.8 * B.length), 0, B.length - 1); return { at: 'lineB', p: [B[k][0], 0, B[k][1]], pose: 'crouch', lamp: h > st.set + 0.7 }; } return { at: 'saddle', p: this.pl('saddle', 0, -4), pose: 'stand', lamp: true };
    }
    if (id === 'brandt') { if (d !== 1 || (m >= 8 && m <= 10) || h < 10 || h >= 15 || day >= 60 || s.has('brandt_shut')) return null; if (g.fire.big) return null; const q = this.pt('landing', 'stand'); return { at: 'landing', p: [q[0], 0, q[2]], pose: 'lean', face: place('landing').yaw + 2.2 }; }
    return null;
  }
  y(x: number, z: number, y = 0) { const g = this.g, h = g.w.terrain.height(x, z), s = g.w.solids.floorAt(x, z, Math.max(y, h) + 1.2, 1.2), w = g.hydro.at(x, z); let q = Math.max(h, s ? s.y : h); if (w && w.kind === 'lake' && g.wx.ice > 5) q = Math.max(q, w.y); return q; }
  put(p: Person, a: Aim) { p.x = a.p[0]; p.z = a.p[2]; p.y = a.p[1] || this.y(p.x, p.z); p.at = a.at; p.pose = a.pose; p.to = null; p.path = null; p.v = 0; if (a.face !== undefined) p.yaw = a.face; }
  /** Slow clock: whole errands at once when the player is far off. */
  step(dt: number, dh: number) {
    const g = this.g, t = g.time; for (const p of this.list) {
      if (p.id === 'ida') { this.walk(p, dt, dh); continue; } const a = this.aim(p.id, t); if (this.hold[p.id] !== undefined && t < this.hold[p.id]! && p.here) { p.v = 0; this.face(p, dt); continue; }
      if (!a) { if (p.here) { const d = Math.hypot(p.x - g.p.x, p.z - g.p.z); if (d > 90 || dh > 0.02 || p.id === 'brandt') { p.here = false; p.at = ''; } else { const e = place(p.id === 'pell' ? 'saddle' : 'kilns'); this.send(p, [e.x, 0, e.z]); this.walk(p, dt, dh); } } continue; }
      if (!p.here) { p.here = true; if (p.id === 'pell') { const e = place('saddle'); p.x = e.x; p.z = e.z; p.y = this.y(p.x, p.z); if (a.at !== 'saddle' && t % 24 > sunTimes(t).rise) this.put(p, a); } else this.put(p, a); }
      p.lamp = !!a.lamp && g.sky() < 0.5; p.hidden = false; if (p.at !== a.at) { const d = Math.hypot(a.p[0] - p.x, a.p[2] - p.z); if (d < 1.2) this.put(p, a); else { if (!p.to || Math.hypot(p.to[0] - a.p[0], p.to[2] - a.p[2]) > 1) this.send(p, a.p); if (this.walk(p, dt, dh)) this.put(p, a); } } else { p.pose = a.pose; p.hidden = !!a.hidden; p.v = 0; if (a.face !== undefined && p.talk <= 0) p.yaw = angTurn(p.yaw, a.face, dt * 2); this.face(p, dt); p.phase += dt * (a.pose === 'work' || a.pose === 'crouch' ? 0.4 : 0); }
    }
  }
  private face(p: Person, dt: number) { const g = this.g, d = Math.hypot(p.x - g.p.x, p.z - g.p.z); p.near = d < 60; const w = yawTo(p.x, p.z, g.p.x, g.p.z); if (p.talk > 0) { p.talk -= dt; if (p.pose === 'stand' || p.pose === 'work' || p.pose === 'crouch' || p.pose === 'lean') { p.yaw = angTurn(p.yaw, w, dt * 3); if (p.pose !== 'lean') p.pose = 'stand'; } } let r = w - p.yaw; r = Math.atan2(Math.sin(r), Math.cos(r)); p.look = damp(p.look, d < 14 && Math.abs(r) < 1.5 ? r : 0, 3, dt); }
  send(p: Person, to: number[]) { const g = this.g; p.to = to; p.path = Math.hypot(to[0] - p.x, to[2] - p.z) > 26 ? g.w.nav.path(p.x, p.z, to[0], to[2], 'man', g.wx.ice > 7) : null; p.pose = 'stand'; }
  /** Walks towards `to`. True on arrival. */
  walk(p: Person, dt: number, dh: number): boolean {
    if (!p.to || !p.here) return !p.to; const g = this.g, sp = (p.id === 'ida' ? p.v || SPEED.ida : SPEED[p.id]) * (1 - 0.35 * smooth(0.2, 0.8, g.wx.snow)); const near = Math.hypot(p.x - g.p.x, p.z - g.p.z) < 90; let left = near && !g.busy && dt > 0 ? sp * dt : sp * 1.0 * dh * 3600 * 0.62; const far = left > 4; if (p.id !== 'ida') p.v = sp; p.near = near;
    while (left > 0) { const q = p.path && p.path.length ? p.path[0] : [p.to[0], p.to[2]], d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < 0.4 || (far && d <= left)) { if (far) { p.x = q[0]; p.z = q[1]; } left -= far ? d : 0; if (far || near) this.print(p); if (p.path && p.path.length) { p.path.shift(); if (!far) break; } else { p.to = null; p.v = 0; p.y = this.y(p.x, p.z, p.y); return true; } } else { const w = yawTo(p.x, p.z, q[0], q[1]); if (far) { p.yaw = w; const k = Math.min(left, d); p.x += (q[0] - p.x) / d * k; p.z += (q[1] - p.z) / d * k; left -= k; this.print(p); } else { p.yaw = angTurn(p.yaw, w, dt * 4); const s = left; let nx = p.x - Math.sin(p.yaw) * s, nz = p.z - Math.cos(p.yaw) * s; const b = { x: nx, z: nz }; g.w.trees.near(nx, nz, 1.6, (i) => { if (g.w.trees.flags[i] & 1) return; const R = g.w.trees.radius(i) + 0.34, dx = b.x - g.w.trees.x[i], dz = b.z - g.w.trees.z[i], e = Math.hypot(dx, dz); if (e < R && e > 0.001) { b.x += dx / e * (R - e) + dz / e * 0.02; b.z += dz / e * (R - e) - dx / e * 0.02; } }); g.w.solids.push(b, p.y + 0.4, p.y + 1.6, 0.3); nx = b.x; nz = b.z; p.x = nx; p.z = nz; p.phase += s / 1.45; left = 0; this.print(p); } } }
    p.y = this.y(p.x, p.z, p.y); p.look = damp(p.look, 0, 2, dt); return false;
  }
  private print(p: Person) { if (p.pose === 'dragged') return; this.g.tracks.step(900 + ['wick', 'pell', 'brandt', 'ida'].indexOf(p.id), FOOT[p.id], p.x, p.z, this.g.time, false, 2.5); }
  bodies() { return this.list.filter((p) => p.here && !p.hidden).map((p) => ({ x: p.x, z: p.z })); }
  save() { const o: any = {}; for (const p of this.list) o[p.id] = { ...p, path: null, to: p.to }; return { l: o, hold: this.hold }; }
  load(d: any) { for (const p of this.list) Object.assign(p, d.l[p.id]); this.hold = d.hold; for (const p of this.list) if (p.to) this.send(p, p.to); }
}
