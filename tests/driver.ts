import { Game, RECIPES, defaultOpts, noInput, type Opts, type Point } from '../src/game';
import { World } from '../src/world/world';
import { yawTo } from '../src/core/math';
import { place } from '../src/world/layout';

/** Plays the game without a screen, using only what a player could do: stand somewhere, look, press the key. */
let shared: World | null = null;
export const world = (seed = 1987) => (shared && shared.seed === seed ? shared : (shared = new World(seed)));
export class Driver {
  g: Game; log: string[] = []; docs: string[] = []; endings: any[] = [];
  constructor(mode = 'ranger', seed = 1987, tune: Partial<Opts['tune']> = {}) { const o = defaultOpts(mode); Object.assign(o.tune, tune); this.g = new Game(o, seed, undefined, world(seed)); this.listen(); }
  private listen() { this.g.on('think', (d) => this.log.push('~ ' + d.text)); this.g.on('note', (d) => this.log.push('# ' + d.text)); this.g.on('doc', (d) => this.docs.push(d.id)); this.g.on('ending', (d) => this.endings.push(d)); }
  /** Real seconds of play. */
  run(sec: number, i: Partial<ReturnType<typeof noInput>> = {}, dt = 0.05) { const inp = { ...noInput(), ...i }; for (let t = 0; t < sec; t += dt) { this.g.step(dt, inp); if (this.g.over) return; } }
  /** Until whatever is being done is done. */
  busy(max = 400) { let n = 0; while (this.g.busy && n++ < max * 20 && !this.g.over) this.g.step(0.05, noInput()); }
  /** Hours of the world, with nobody in it but the clock. Keeps the ranger alive and out of the way. */
  pass(h: number) { const b = this.g.body.save(); this.g.skip(h); this.g.body.load(b); this.g.body.tune = this.g.opts.tune; }
  until(day: number, hour: number) { const t = day * 24 + hour; if (t > this.g.time) this.pass(t - this.g.time); }
  at(x: number, z: number, y?: number, yaw = 0) { this.g.p.put(x, z, yaw, y); this.g.p.pitch = 0; this.g.step(0.02, noInput()); this.g.refresh(0); }
  place(id: string, dx = 0, dz = 0) { const p = place(id); this.at(p.x + dx, p.z + dz); }
  /** Stands by a named point, looks at it, and requires the game to offer it. */
  goto(st: string, pt: string, d = 1.1): Point | null {
    const g = this.g, q = g.w.solids.pt(st, pt) ?? g.w.caves[0].pts[pt]; if (!q) throw new Error('no point ' + st + '.' + pt); return this.aim(q[0], q[1], q[2], (p) => p.key.startsWith(st + '.' + pt), d);
  }
  aim(x: number, y: number, z: number, want: (p: Point) => boolean, d = 1.1): Point | null {
    const g = this.g; for (const r of [d, 0.7, 1.6, 2.1]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.283, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; g.p.put(px, pz, 0, Math.min(y + 0.5, 1e9)); const c = g.w.caveAt(px, y, pz); const f = g.w.solids.floorAt(px, pz, y + 0.3, 0.6); const h = c ? c.at(px, pz).y : g.w.terrain.height(px, pz); const fy = Math.max(h, f ? f.y : -1e9); if (Math.abs(fy - y) > 2.6) continue; const b = { x: px, z: pz }; if (g.w.solids.push(b, fy + 0.35, fy + 1.6, 0.3) && Math.hypot(b.x - px, b.z - pz) > 0.05) continue; if (c && c.at(px, pz).out > -0.3) continue;
      g.p.y = fy; g.p.zone = g.w.solids.zoneAt(px, fy + 0.9, pz); g.p.cave = c; g.p.eye = 1.68; g.p.crouch = 0; g.refresh(0); g.p.yaw = yawTo(px, pz, x, z); g.p.pitch = Math.atan2(y - (fy + g.p.eye), Math.hypot(x - px, z - pz)); if (g.p.pitch < -1.45) continue; const l = g.look(); if (l && want(l)) { g.focus = l; return l; }
    } return null;
  }
  /** Runs a verb whose text contains `t`. Returns why not, or ''. */
  verb(t: string, wait = true): string { const g = this.g, f = g.focus; if (!f) return 'nothing in focus'; const k = f.verbs.findIndex((v) => v.t.toLowerCase().includes(t.toLowerCase())); if (k < 0) return `no "${t}" among [${f.verbs.map((v) => v.t).join(' | ')}] at ${f.key}`; const v = f.verbs[k]; if (v.why) return 'cannot: ' + v.why; g.use(k); if (wait) this.busy(); return ''; }
  do(st: string, pt: string, t: string): string { const p = this.goto(st, pt); if (!p) { const f = this.g.look(); return `cannot focus ${st}.${pt} (saw ${f?.key})`; } return this.verb(t); }
  pick(t: string): string { const c = this.g.choice; if (!c) return 'no choice open'; const k = c.opts.findIndex((o) => o.t.toLowerCase().includes(t.toLowerCase())); if (k < 0) return `no option "${t}" among [${c.opts.map((o) => o.t).join(' | ')}]`; if (c.opts[k].why) return 'cannot: ' + c.opts[k].why; this.g.pick(k); this.busy(); return ''; }
  /** Listens to the end of what is being said. */
  hear() { const s = this.g.story; let n = 0; while (s.talk && !s.ready && n++ < 60) s.next(); }
  say(id: string): string { const s = this.g.story; this.hear(); if (!s.talk) return 'not talking'; if (!s.talk.opts.some((o) => o.id === id)) return `no topic "${id}" among [${s.talk.opts.map((o) => o.id).join(' ')}]`; s.choose(id); this.hear(); return ''; }
  bye() { const s = this.g.story; this.hear(); if (!s.talk) return; if (s.talk.over) { s.next(); return; } const o = s.talk.opts.find((q) => q.id === 'bye' || q.end); if (o) { s.choose(o.id); this.hear(); s.next(); } if (s.talk) s.bye(); }
  /** Goes to where somebody is and talks. */
  meet(who: 'wick' | 'pell' | 'brandt' | 'ida'): string { const g = this.g, p = g.story.people.l[who]; if (!p.here) return who + ' is not here'; if (p.hidden) return who + ' is out of sight'; g.p.put(p.x, p.z, 0, p.y); const y = p.y + (p.pose === 'sit' ? 0.9 : 1.4); const f = this.aim(p.x, y, p.z, (q) => q.key === 'pp' + who, 1.6); if (!f) return `cannot focus ${who} at ${p.at}`; const e = this.verb('talk'); return e || (g.story.talk ? '' : 'no talk'); }

  // ------------------------------------------------------------------ longer jobs, done the way a player does them
  /** Walks there on legs, the way a person would find. False if it could not be done in `max` real seconds. */
  walk(x: number, z: number, o: { run?: boolean; max?: number; r?: number; stop?: () => boolean; dt?: number } = {}): boolean {
    const g = this.g, dt = o.dt ?? 0.08, r = o.r ?? 1.4; let t = 0, best = 1e9, bt = 0; let P = g.w.nav.path(g.p.x, g.p.z, x, z, 'man', g.wx.ice > 7) ?? []; P.push([x, z]);
    while (t < (o.max ?? 2400) && !g.over) {
      if (o.stop?.()) return true; if (Math.hypot(g.p.x - x, g.p.z - z) < r) return true; while (P.length > 1 && Math.hypot(P[0][0] - g.p.x, P[0][1] - g.p.z) < 1.6) P.shift(); const q = P[0] ?? [x, z];
      if (g.busy || g.choice || g.story.talk) return false; g.p.yaw = yawTo(g.p.x, g.p.z, q[0], q[1]); const e = Math.hypot(q[0] - g.p.x, q[1] - g.p.z) + P.length * 50; if (e < best - 0.4) { best = e; bt = t; } else if (t - bt > 4) { g.p.yaw += (Math.floor(t * 0.7) % 2 ? 1 : -1) * 1.1; if (t - bt > 14) { P = g.w.nav.path(g.p.x, g.p.z, x, z, 'man', g.wx.ice > 7) ?? []; P.push([x, z]); best = 1e9; } }
      g.step(dt, { ...noInput(), mz: 1, run: !!o.run && g.p.stamina > 0.35, jump: t - bt > 3 }); t += dt;
    } return false;
  }
  /** Looks at bare ground in some direction, and requires the game to offer it. */
  ground(): Point | null { const g = this.g, y0 = g.p.yaw; for (let k = 0; k < 12; k++) { g.p.yaw = y0 + k * 0.52; for (const pi of [-0.75, -0.6, -0.9]) { g.p.pitch = pi; const l = g.look(); if (l && l.key === 'gr') { g.focus = l; return l; } } } return null; }
  /** Works at a laid fire until it burns by itself. Says how many matches it took, or why it failed. */
  light(f = this.g.fires[this.g.fires.length - 1], tries = 8): string {
    const g = this.g, at = () => this.aim(f.x, f.y + 0.12, f.z, (p) => p.key === 'fire' + f.id, 1.1); for (let n = 0; n < tries && f.stage !== 'lit' && !g.over; n++) {
      if (!at()) return 'cannot get at the fire'; const e = this.verb('Strike'); if (e) return e; for (let s = 0; s < 400 && (f.stage === 'match' || f.stage === 'tinder' || f.stage === 'kindling'); s++) g.step(0.1, { ...noInput(), use: true }); if ((f.stage as string) === 'lit') return ''; if (at() && !f.tinder) { const w = this.verb('Lay tinder'); if (w) return w; } if (at() && f.kindling < 3) this.verb('kindling');
    } return (f.stage as string) === 'lit' ? '' : 'would not catch';
  }
  /** Lays a fire on the ground here and gets it going. */
  /** Lays and lights a fire. With a spot given, it goes there: from one side, looking down at it. */
  campfire(spot?: [number, number]): string { if (spot) { const g = this.g; g.p.yaw = yawTo(g.p.x, g.p.z, spot[0], spot[1]); g.p.pitch = -0.75; const f = g.look(); if (f?.key === 'gr') { g.focus = f; const e = this.verb('Lay a fire'); return e || this.light(); } } if (!this.ground()) return 'no ground to lay a fire on'; const e = this.verb('Lay a fire'); return e || this.light(); }
  feed(f = this.g.fires[this.g.fires.length - 1], n = 3): string { for (let i = 0; i < n; i++) { if (!this.aim(f.x, f.y + 0.12, f.z, (p) => p.key === 'fire' + f.id, 1.1)) return 'cannot get at the fire'; const e = this.verb('Add firewood'); if (e) return e.includes('plenty') ? '' : e; } return ''; }
  stovePoint() { const b = this.g.base.stove; return this.aim(b.x, b.y + 0.1, b.z, (p) => p.key === 'fire' + b.id, 1.0); }
  stove(): string { const s = this.g.base.stove; if (s.stage === 'lit') { this.stovePoint(); this.verb('Add firewood'); return ''; } if (s.stage === 'embers') { this.stovePoint(); this.verb('Add firewood'); this.stovePoint(); this.verb('Add kindling'); for (let i = 0; i < 4 && s.stage as string === 'embers'; i++) this.wait(0.2); if (s.stage as string === 'lit') return ''; } for (let i = 0; i < 6 && !s.tinder; i++) { if (!this.stovePoint()) return 'cannot reach the stove'; const shave = this.g.focus?.verbs[0]?.t.startsWith('Shave'); const e = this.verb(shave ? 'Shave' : 'Lay tinder'); if (e) return e; this.busy(); } while (s.kindling < 3) { this.stovePoint(); const e = this.verb('kindling'); if (e) return e; } while (s.fuel < 3) { this.stovePoint(); const e = this.verb('Load'); if (e) return e; } return this.light(s); }
  lamp() { if (!this.g.lamp) this.g.toggleLamp(); }
  /** Waits by choosing to wait. */
  wait(h: number) { this.g.rest(h); this.busy(); }
  sleep(h: number, bed = 1.9) { this.g.sleep(h, bed); this.busy(); }
  /** At the set in the cabin, at an hour when somebody is there. */
  radio(day: number, hour: number): string { this.until(day, hour); const e = this.g.story.ring ? this.do('cabin', 'radio', 'Answer') : this.do('cabin', 'radio', 'Call'); return e || (this.g.story.talk ? '' : 'nobody answered'); }
  /** The first call, and the first word. */
  hello(): string { const e = this.radio(0, 19.3); if (e) return e; const s = this.say('hello'); if (s) return s; this.bye(); return ''; }
  crate(): string { return this.do('landing', 'crate', 'Take everything'); }
  tools() { must0(this.crate()); must0(this.do('cabin', 'block', 'hatchet')); this.g.w.solids.open.add('cabin.door'); }
  /** Aims at a thing that moves. */
  beast(key: string, x: number, y: number, z: number, d = 1.4) { return this.aim(x, y, z, (p) => p.key === key, d); }
  /** Uses something in the pack by what it says. */
  item(id: string, verb: string): string { const g = this.g, s = g.bag.get(id); if (!s) return 'no ' + id; const v = g.verbs(s).find((q) => q.t.toLowerCase().includes(verb.toLowerCase())); if (!v) return `no "${verb}" on ${id}`; if (v.why) return 'cannot: ' + v.why; v.run(); this.busy(); return ''; }
  make(id: string): string { const g = this.g, r = RECIPES.find((q) => q.id === id)!; const w = g.canMake(r); if (w) return w; g.make(r); this.busy(); return ''; }
}
const must0 = (e: string) => { if (e) throw new Error(e); };
