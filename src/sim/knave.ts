import { angTurn, clamp, damp, smooth, yawTo } from '../core/math';
import type { World } from '../world/world';
import type { Pose } from './fauna';

/** One raven with a broken wing and a long memory. */
export type KState = 'unmet' | 'hurt' | 'splint' | 'cage' | 'home' | 'with' | 'away' | 'gone' | 'dead';
export class Knave {
  st: KState = 'unmet'; trust = 0; food = 0.4; wing = 0; x = 0; y = 0; z = 0; yaw = 0; v = 0; phase = 0; pose: Pose = 'perch'; tx = 0; ty = 0; tz = 0; tm = 0; seen = 0; say: { t: number; k: string } | null = null; gifts = 0; met = -1; stole: string[] = []; lead = ''; calls = 0; hop = 0; mute = 0; alarm = 0; shares = 0; grabbed = 0; fed = -99; mode: 'perch' | 'fly' | 'hop' = 'perch';
  constructor(public w: World) {}
  /** Quick to lose. Each step nearer is smaller than the last. */
  bond(d: number) { this.trust = clamp(this.trust + (d > 0 ? d * Math.pow(1 - Math.max(0, this.trust), 0.8) : d), -1, 1); }
  at(x: number, y: number, z: number) { this.x = this.tx = x; this.y = this.ty = y; this.z = this.tz = z; this.mode = 'perch'; this.v = 0; }
  /** Slow things: hunger, healing, whether it stays. */
  slow(dt: number, t: number) { if (this.st === 'unmet' || this.st === 'gone' || this.st === 'dead') return; const free = this.wing >= 1 && this.st !== 'cage'; this.food = clamp(this.food - dt * (free ? 0.004 : 0.014)); if (this.st === 'splint' || this.st === 'cage' || this.st === 'home') this.wing = Math.min(1, this.wing + dt / 24 * (this.food > 0.15 ? 0.125 : 0.04)); if (this.food < 0.08 && this.st !== 'hurt') this.bond(-dt * 0.004); if (this.st === 'cage') this.bond(-dt * 0.0024); if (this.st === 'hurt' && this.met >= 0 && t - this.met > 62) this.st = 'dead'; if (this.wing >= 1 && this.st === 'splint') this.st = this.trust > 0.12 ? 'home' : 'gone'; if (this.st === 'home' && this.wing >= 1 && this.trust > 0.34) this.st = 'with'; if (this.st === 'with' && this.trust < 0.05) this.st = 'away'; if (this.st === 'away' && this.trust < -0.35) this.st = 'gone'; }
  /** Moving about near the player. home = the porch rail. */
  move(dt: number, p: { x: number; y: number; z: number; yaw: number; speed: number; indoor: boolean }, home: number[], night: boolean, rnd: () => number, floor: (x: number, z: number) => number) {
    this.tm -= dt; if (this.say) { this.say.t -= dt; if (this.say.t <= 0) this.say = null; } const flies = this.wing >= 1 && (this.st === 'with' || this.st === 'home' || this.st === 'away'); const d = Math.hypot(p.x - this.x, p.z - this.z);
    if (!flies) { if (this.st === 'splint' && this.tm <= 0) { this.tm = 3 + rnd() * 9; if (rnd() < 0.4) this.hop = 1; this.yaw += (rnd() - 0.5) * 1.8; } this.hop = Math.max(0, this.hop - dt * 3); this.pose = 'perch'; if (d < 6) this.yaw = angTurn(this.yaw, yawTo(this.x, this.z, p.x, p.z), dt * 1.5); return; }
    if (this.mode !== 'fly') {
      this.v = 0; this.pose = 'perch'; const far = this.st === 'with' && !night && !p.indoor ? d > 26 : false, back = (night || this.st !== 'with' || p.indoor) && Math.hypot(home[0] - this.x, home[2] - this.z) > 3; if (d < 9) this.yaw = angTurn(this.yaw, yawTo(this.x, this.z, p.x, p.z), dt * 2);
      if (this.tm <= 0 || far) { if (back) this.go(home[0], home[1], home[2]); else if (this.st === 'with' && !night && !p.indoor) { const a = p.yaw + (rnd() - 0.5) * 2.4, r = 7 + rnd() * 10, x = p.x - Math.sin(a) * r, z = p.z - Math.cos(a) * r; let bx = x, bz = z, by = floor(x, z) + 0.02, bd = 7; this.w.trees.near(x, z, 7, (i) => { const q = Math.hypot(this.w.trees.x[i] - x, this.w.trees.z[i] - z), hh = this.w.trees.heightOf(i); if (q < bd && hh < 26 && !(this.w.trees.flags[i] & 1)) { bd = q; bx = this.w.trees.x[i] + 0.35; bz = this.w.trees.z[i]; by = this.w.trees.y[i] + Math.min(hh * 0.4, 5.5); } }); if (rnd() < 0.45) { bx = x; bz = z; by = floor(x, z) + 0.02; } this.go(bx, by, bz); } this.tm = 5 + rnd() * 16; }
    } else { const l = Math.hypot(this.tx - this.x, this.tz - this.z); this.pose = 'fly'; this.yaw = angTurn(this.yaw, yawTo(this.x, this.z, this.tx, this.tz), dt * 3.4); this.v = damp(this.v, l < 6 ? 3.2 : 9.5, 3, dt); this.x -= Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt; const ty = l > 9 ? Math.max(this.ty, floor(this.x, this.z) + 3.5) + 1.5 : this.ty; this.y = damp(this.y, ty, l < 9 ? 2.6 : 1.2, dt); this.y = Math.max(this.y, floor(this.x, this.z) + 0.02); this.phase += dt * (3.4 + 1.5 * smooth(4, 0, this.v)); if (l < 0.6 || (l < 2 && this.v < 3.4)) { this.at(this.tx, this.ty, this.tz); this.tm = 5 + rnd() * 18; } }
  }
  go(x: number, y: number, z: number) { this.tx = x; this.ty = y; this.tz = z; this.mode = 'fly'; this.tm = 20; }
  save() { const { w, ...o } = this; void w; return JSON.parse(JSON.stringify(o)); } load(d: any) { Object.assign(this, d); }
}
