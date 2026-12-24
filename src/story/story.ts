import { clamp, dist, lerp, smooth, wrapPi, yawTo } from '../core/math';
import { monthIdx, sunTimes } from '../core/cal';
import { hash2 } from '../core/rng';
import { place } from '../world/layout';
import { Bag, ITEMS, Stack } from '../sim/items';
import { Kd } from '../sim/fauna';
import { Foot } from '../sim/tracks';
import { warmth } from '../sim/fire';
import type { Busy, Game, Point, Snare, Verb } from '../game';
import { CLUE, CLUES, E, QUESTIONS, linkNote } from './clues';
import { DOCS } from './docs';
import { People, Who } from './people';
import { NAMES, Speaker, Topic, greet, topics } from './talk';
import { placePoints } from './places';
import { haul, plant, questHour, questStep, questStart, rescue } from './quests';
import { ending } from './endings';

export interface Line { who: Speaker | 'me' | 'note'; text: string; }
export interface Talk { who: Speaker; via: 'radio' | 'tower' | 'face'; name: string; lines: Line[]; i: number; opts: Topic[]; over: boolean; }
export type QId = 'cold' | 'wire' | 'sow' | 'burn' | 'tower' | 'slow' | 'order' | 'knave' | 'water' | 'year';
export const QNAME: Record<QId, string> = { cold: 'Cold hands', wire: 'Wire', sow: 'The sow', burn: 'What burns', tower: 'Aldermere Two', slow: 'Slow fire', order: 'The order', knave: 'The raven', water: 'High water', year: 'A year and a day' };
export interface QState { st: 'open' | 'done'; t0: number; t1?: number; how?: string; }
export interface Ida { st: 'none' | 'lost' | 'warm' | 'safe' | 'dead'; core: number; coat: boolean; wrapped: boolean; splint: boolean; mode: 'burrow' | 'walk' | 'drag'; found: number; hot: number; how: string; }
export interface Obj { id: string; x: number; y: number; z: number; }

export class Story {
  f: Record<string, number> = {}; clues: Record<string, number> = {}; docs: Record<string, number> = {}; pins: Record<string, string> = {}; links: [string, string][] = []; pos: Record<string, [number, number]> = {}; tr: Record<Who | 'maren', number> = { maren: 0.2, wick: 0.08, pell: -0.05, brandt: 0.15, ida: 0 }; said_: Record<string, number> = {}; met: Record<string, number> = {}; seen: Record<string, number> = {}; q: Partial<Record<QId, QState>> = {}; crate = new Bag(); forest = 0; flood = 0; talk: Talk | null = null; people: People; ida: Ida = { st: 'none', core: 36, coat: false, wrapped: false, splint: false, mode: 'burrow', found: -1, hot: -9, how: '' }; objs: Obj[] = []; ended: { id: string; title: string; text: string[]; wounded: boolean } | null = null; broken = 0; bury = 0; ring: string | null = null; scares = 0; lights: { x: number; y: number; z: number; k: number }[] = []; drugged = -1;
  constructor(public g: Game) { this.people = new People(g); questStart(this); }

  // ---------------------------------------------------------------- memory
  has(k: string) { return this.f[k] !== undefined; } set(k: string, v = this.g.time) { if (this.f[k] === undefined) this.f[k] = v; } once(k: string, mark = true) { if (this.f['1' + k] !== undefined) return false; if (mark) this.f['1' + k] = this.g.time; return true; }
  mark(w: string, id: string) { this.said_[w + '.' + id] = this.g.time; } said(w: string, id: string) { return this.said_[w + '.' + id] !== undefined; }
  /** Asked too early: the question stays, for when something has changed. */
  unsay(w: string, id: string) { delete this.said_[w + '.' + id]; } bond(w: Who | 'maren', d: number) { this.tr[w] = clamp(this.tr[w] + d, -1, 1); } note(t: string) { this.g.note(t, 'story'); }
  knows(id: string) { return this.clues[id] !== undefined; }
  clue(id: string) { if (!CLUE[id] || this.knows(id)) return false; this.clues[id] = this.g.time; this.g.emit('clue', { id }); this.g.note(`${CLUE[id].card}. ${CLUE[id].note}`, 'clue'); return true; }
  knowsE(e: E) { let n = 0; for (const c of CLUES) if (this.knows(c.id) && c.says.includes(e)) n++; return n; }
  read(id: string, clue?: string) { if (!DOCS[id]) return; this.docs[id] = this.docs[id] ?? this.g.time; this.g.emit('doc', { id }); if (clue) this.clue(clue); }
  /** Evidence that would stand up on a table at the Kilns. */
  real() { return ['limp_tracks', 'ida_photo', 'whistle', 'guide_hand', 'application', 'bearings', 'pell_notwick', 'boots', 'wick_labels', 'search_photo'].filter((c) => this.knows(c)).length; }
  // ---------------------------------------------------------------- quests
  qst(id: QId) { return this.q[id]?.st ?? 'none'; }
  qopen(id: QId, note?: string) { if (this.q[id]) return; this.q[id] = { st: 'open', t0: this.g.time }; if (note) this.note(note); this.g.emit('quest', { id, st: 'open' }); }
  qdone(id: QId, how: string, note?: string) { const q = this.q[id] ?? (this.q[id] = { st: 'open', t0: this.g.time }); if (q.st === 'done') return; q.st = 'done'; q.how = how; q.t1 = this.g.time; if (note) this.note(note); this.g.emit('quest', { id, st: 'done', how }); }

  // ---------------------------------------------------------------- the board
  answers(q: string): string[] { const base: Record<string, string[]> = { night: ['nov3'], voss: ['drowned'], why: [], grave: [], wick: this.met.wick ? ['hermit'] : [], tower: this.has('voice_met') ? ['maren', 'recording'] : [], call: [], fire: this.has('brandt_lie') || this.said('maren', 'file') ? ['lightning'] : [] }; const o = new Set(base[q]); for (const c of CLUES) if (this.knows(c.id)) for (const h of c.hints) { const [a, b] = h.split('.'); if (a === q) o.add(b); } if (q === 'voss' && this.said('maren', 'pell')) o.add('pell'); if (q === 'tower' && this.has('voice_met')) for (const k of ['pell', 'brandt'] as const) if (this.met[k]) o.add(k); return Object.keys(QUESTIONS.find((x) => x.id === q)!.a).filter((a) => o.has(a)); }
  open(q: string) { return this.answers(q).length > 0; }
  pin(q: string, a: string | null) { if (a === null) delete this.pins[q]; else if (this.answers(q).includes(a)) { this.pins[q] = a; this.g.emit('pin', { q, a }); } }
  link(a: string, b: string): string { const i = this.links.findIndex((l) => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a)); if (i >= 0) { this.links.splice(i, 1); return ''; } this.links.push([a, b]); const n = linkNote(a, b); this.g.emit('link', { a, b, n }); return n; }

  // ---------------------------------------------------------------- talking
  radioHours() { const h = this.g.hour, d = this.g.day % 5 + 1; return h >= 7 && h < 8 ? 'maren' : h >= 19 && h < 21 ? (d === 5 && this.g.day !== 59 ? 'relief' : 'maren') : null; }
  start(who: Speaker, via: Talk['via']) { const l = greet(this, who); this.talk = { who, via, name: who === 'wick' && this.has('voss_true') ? 'Elias Voss' : NAMES[who], lines: this.lines(who, l), i: 0, opts: [], over: false }; this.met[who] = this.met[who] ?? this.g.time; if (who === 'maren' && this.f['day' + this.g.day] === undefined) { this.f['day' + this.g.day] = 1; if (this.said('maren', 'hello')) this.bond('maren', 0.035); } if ((who === 'wick' || who === 'pell') && this.f[who + this.g.day] === undefined) { this.f[who + this.g.day] = 1; this.bond(who, 0.05); } this.opts(); if (via === 'face') { const p = this.people.l[who as Who]; if (p) { this.people.hold[who as Who] = this.g.time + 0.6; p.talk = 99; } } this.g.emit('talk', { who, via }); }
  private lines(who: Speaker, l: string[]): Line[] { return l.map((t) => (t.startsWith('>') ? { who: 'me' as const, text: t.slice(1).trim() } : t.startsWith('*') ? { who: 'note' as const, text: t.slice(1).trim() } : { who, text: t })); }
  private opts(sub?: Topic[]) { const t = this.talk!; const l = (sub ?? topics(this, t.who)).filter((o) => o.again || !this.said(t.who, o.id)); t.opts = l; if (!l.length) t.over = true; }
  next() { const t = this.talk; if (!t) return; if (t.i < t.lines.length - 1) { t.i++; this.g.emit('line', t.lines[t.i]); } else if (t.over) this.bye(); }
  /** All lines heard: the answers can be given. */
  get ready() { const t = this.talk; return !!t && t.i >= t.lines.length - 1; }
  choose(id: string): string[] { const t = this.talk; if (!t) return []; const o = t.opts.find((q) => q.id === id); if (!o) return []; t.i = t.lines.length - 1; this.mark(t.who, o.id); const a = o.a(); if (!this.talk) return a; t.lines = [{ who: 'me', text: o.q }, ...this.lines(t.who, a)]; t.i = 0; t.name = t.who === 'wick' && this.has('voss_true') ? 'Elias Voss' : t.name; if (o.end) { t.opts = []; t.over = true; } else this.opts(o.opts?.()); this.g.emit('line', t.lines[0]); return a; }
  bye() { const t = this.talk; if (!t) return; const p = this.people.l[t.who as Who]; if (p) p.talk = 0; this.talk = null; if (this.f.told_alive === undefined && t.who === 'voice') this.set('voice_done'); this.g.emit('talk_end', { who: t.who }); if (this.pend) { const e = this.pend; this.pend = null; this.ended = e; this.g.emit('ending', e); } }
  private pend: Story['ended'] = null;
  finish(key: string) { this.pend = ending(this, key); if (!this.talk) { this.ended = this.pend; this.pend = null; this.g.emit('ending', this.ended); } this.qdone('year', this.ended?.id ?? this.pend?.id ?? key); }
  /** Three falling notes: who has them. */
  whistle(from: 'wick' | 'tower' | 'knave') { this.set('heard_' + from); const n = ['wick', 'tower', 'knave'].filter((k) => this.has('heard_' + k)).length; if (n >= 2) this.clue('whistle'); this.g.emit('whistle', { from }); }

  // ---------------------------------------------------------------- pell's wire
  line(k: 'A' | 'B'): number[][] { return k === 'A' ? [[-400, 300], [-365, 345], [-345, 400], [-350, 455], [-380, 510], [-430, 548]] : [[-300, 540], [-262, 492], [-205, 478], [-150, 506], [-95, 540]]; }
  routine(): string[] { const o: string[] = []; const n = (id: string) => this.f[id] !== undefined; if (n('r_lineA')) o.push('a line of wire along the edge of the Soak'); if (n('r_lineB')) o.push('another by the Long Meadow, set at dusk'); if (n('r_camp')) o.push('a camp in the ravine under the south saddle'); if (n('r_days')) o.push('he comes on the second and the fourth'); if (n('r_saddle')) o.push('nailed boots on the saddle, going both ways'); return o; }
  dogProof() { return ['dog_prints', 'dog_scat'].filter((k) => this.has(k)).length + (this.g.bag.has('dogcollar') ? 1 : 0); }
  wolvesShot() { return this.g.fauna.log['you:wolf'] ?? 0; }

  // ---------------------------------------------------------------- hooks from the game
  bodies() { const b = this.people.bodies(); return b; } hutTemp() { return this.has('wick_gone') ? -40 : 15; }
  interrupt(b: Busy): string | null { if (this.ring && b.kind !== 'work' && this.once('ringing' + this.ring)) return 'The radio.'; const g = this.g; if (b.kind === 'sleep' && this.qst('burn') === 'open' && g.fire.burning.size && this.once('smoke_wake')) return 'I can smell smoke.'; return null; }
  step(dt: number, dh: number) { this.people.step(dt, dh); questStep(this, dt, dh); }
  hour(h: number) { questHour(this, h); }
  points(add: (p: Point) => void) { placePoints(this, add); }
  rescue(why: string) { return rescue(this, why); } haul() { return haul(this); }
  snareVerbs(s: Snare, vs: Verb[]) { const g = this.g; this.seen.wire = this.seen.wire ?? g.time; const near = (k: 'A' | 'B') => this.line(k).some((p) => dist(p[0], p[1], s.x, s.z) < 12); if (near('A')) this.set('r_lineA'); if (near('B')) this.set('r_lineB'); if (this.qst('wire') === 'none') this.qopen('wire', 'Brass wire at hare height, a peg cut with a good knife. It is somebody\'s round.'); vs.push({ t: 'Take it up', run: () => { g.snares = g.snares.filter((q) => q !== s); g.give('wire', 1); this.broken++; g.sfx('snap'); this.brokeTerms(); if (this.broken === 1) g.think('Eleven more of these, or twenty.'); } }); if (!s.sprung && !s.caught) vs.push({ t: 'Push a green stick through it', run: () => { s.sprung = true; this.broken += 0.6; this.brokeTerms(); g.think('It will close on that. Somebody else has done this before me.'); } }); }
  private brokeTerms() { if (this.has('pell_terms') && !this.has('pell_broken')) { this.set('pell_broken'); this.bond('pell', -0.5); this.note('I took up wire I had shaken hands on.'); } }
  itemVerbs(s: Stack): Verb[] { const v: Verb[] = [], g = this.g; if (s.id === 'seedling') { const [x, z] = g.ahead(1), bare = g.w.biome.char(x, z) > 0.35 || g.fire.burnt[g.fire.idx(x, z)] > 0; v.push({ t: 'Plant them here', why: g.local.indoor > 0.3 || g.p.cave || g.p.wade > 0.05 ? 'Not in here.' : !bare ? 'There are trees enough here. Where nothing stands.' : g.wx.snow > 0.12 ? 'The ground is like iron under that.' : undefined, run: () => plant(this) }); } if (s.id === 'dogcollar') v.push({ t: 'Read the tag', run: () => g.think('HARROW FARM. The leather is chewed from the inside.') }); if (s.id === 'badge') v.push({ t: 'Look closer', run: () => g.think('Brass, a number two. Mine is a nine.') }); if (['venison', 'hare', 'trout', 'bearmeat', 'honey', 'bait'].includes(s.id) && !g.local.indoor && (this.qst('sow') === 'open' || this.qst('order') === 'open' || s.id === 'bait')) { v.push({ t: 'Leave it here as bait', why: s.id === 'bait' || s.n >= 2 ? undefined : 'Not enough of it to walk across a valley for.', run: () => this.bait(s, false) }); if (g.bag.has('draught') && this.qst('sow') === 'open') v.push({ t: 'Leave it here, with the draught in it', why: s.id === 'bait' || s.n >= 2 || s.id === 'honey' ? undefined : 'Not enough to hide the taste.', run: () => this.bait(s, true) }); } return v; }
  bait(s: Stack, drug: boolean) { const g = this.g, [x, z] = g.ahead(1.2); const n = s.id === 'honey' ? 1 : s.id === 'bait' ? 1 : Math.min(6, s.n); g.bag.takeStack(s, n); if (drug) g.bag.take('draught', 1); const kg = s.id === 'bait' ? 9 : s.id === 'honey' ? 5 : 2 + n * 1.3; g.fauna.dead.push({ id: g.fauna.next++, k: Kd.Hare, x, z, t: g.time, meat: kg, full: kg, cause: drug ? 'bait+' : 'bait', hide: false, bones: false, tag: 'bait', yaw: 0 }); g.sfx('thud'); g.think(drug ? 'It smells of socks and summer. She will not mind.' : 'Now go away, and let the wind do it.'); this.set('baited'); }
  /** Things the rest of the game says. */
  on(t: string, d: any) {
    const g = this.g; switch (t) {
      case 'burning': g.ask({ title: 'You are warm. You are too warm.', text: 'The coat is unbearable.', opts: [{ t: 'Take it off', run: () => { g.body.worn.coat = null; g.drop({ id: 'coat', n: 1, w: 0, q: 1, f: 0 }, g.p.x + 0.4, g.p.z); g.bag.take('coat', 1); g.ledger.add(g.time, 'coat', 'You took off your coat because you felt warm'); g.think('Fold it. So it does not crease.'); } }, { t: 'Sit on your hands. It is lying to you', run: () => { g.think('It is not warm. It is not warm. It is not warm.'); } }] }); break;
      case 'studied': { const p = d.pr; if (p.f === Foot.BootDrag) { this.clue('limp_tracks'); this.set('limp_seen'); } if (p.f === Foot.BootOld) { const dd = Math.floor(p.t / 24) % 5 + 1; this.set('nail' + dd); if (this.has('nail2') && this.has('nail4')) { if (!this.has('r_days')) { this.set('r_days'); this.note('Nailed boots again. The second, the fourth. He keeps hours.'); } } if (dist(p.x, p.z, place('saddle').x, place('saddle').z) < 90) this.set('r_saddle'); if (this.qst('wire') === 'none' && g.day >= 6) this.qopen('wire', 'Nailed boots that are not mine, and a bent pin of brass wire trodden into the print.'); } if (p.f === Foot.Dog) { this.set('dog_prints'); this.set('dog_seen'); if (this.once('dogn')) this.note('A dog on the south saddle. No wolf puts its feet down like that.'); } if (p.f === Foot.Bear && this.qst('sow') === 'none' && g.day >= 10) this.qopen('sow', 'One forefoot hardly touches. There is a wire drawn through the print.'); break; }
      case 'mark': { const m = d.m; if (m.id) { this.set(m.id); if (m.id === 'dog_scat') { this.set('dog_seen'); this.note('White wool in the scat. We have no sheep.'); } } break; }
      case 'ate': if (d.id === 'honey') this.set('honey_ate'); break; case 'guide_open': this.guideOpened(); break;
      case 'shot': for (const p of this.people.list) if (p.here && dist(p.x, p.z, g.p.x, g.p.z) < 500 && p.id === 'pell') { this.set('pell_bolt'); this.bond('pell', -0.05); } break;
            case 'died': if (d.tag === 'sow' && this.qst('sow') !== 'done') { this.qdone('sow', d.mine ? 'cull' : 'lost', d.mine ? 'One shot, or it felt like one. There was wire in her to the bone.' : undefined); this.cub(); } break;
      case 'bear_attack': this.set('bear_attacked'); break; case 'carcass': if (d.d.cause === 'wire' && d.d.k === Kd.Wolf) { this.seen.wolfwire = g.time; this.note('A wolf in wire, under the den rocks. It had dug a ring round itself.'); if (this.qst('wire') === 'none') this.qopen('wire'); } break;
      case 'howl': this.set('howl'); break; case 'woke': this.woke(d.h); break; case 'burnt': this.burnt(d.x, d.z); break;
      case 'wildfire': if (d.cause !== 'strike') this.qopen('burn', d.cause === 'you' ? 'I did this. It went from my fire into the grass.' : 'Dry lightning on the east side, and two smokes where there were none.'); break;
      case 'snare_take': if (d.s.owner === 'pell') { this.broken += 0.5; this.brokeTerms(); } break; case 'shared': this.note('Opened a carcass for the raven, and stood back.'); break;
    }
  }
  private cub() { const g = this.g, c = g.fauna.a.find((a) => a.tag === 'cub'); if (c) { c.tag = undefined; if (g.day < 26) { g.fauna.remove(c); this.note('No sign of the cub.'); } } }
  private burnt(x: number, z: number) { const g = this.g; const hit = (id: string, r: number) => dist(x, z, place(id).x, place(id).z) < r; if (hit('camp', 22) && !this.has('camp_burned')) { this.set('camp_burned'); g.w.solids.off.add('camp.camp'); g.w.solids.off.add('camp.grease'); g.emit('tags'); } if (hit('queen', 9)) this.set('queen_burned'); if (hit('field', 26)) this.set('field_burned'); if (hit('landing', 12)) this.set('landing_burned'); }
  private woke(h: number) { const g = this.g; if (h > 3 && g.p.zone?.id === 'cabin' && this.has('scare1_ready') && !this.has('scare1')) this.correct(); }
  /** Quiet thing one: somebody has written in the field guide. */
  correct() { if (this.has('scare1')) return; const g = this.g; this.set('scare1'); this.scares++; const w = g.guide.wrongOnes(); const ids = w.length ? w : Object.keys(g.guide.e).filter((k) => !g.guide.ok(k)).slice(0, 1); if (!ids.length) { g.guide.seen('destroyer', g.time); ids.push('destroyer'); } for (const id of ids) { const e = g.guide.e[id]; e.wrong = false; e.hand = 'voss'; } this.f.scare1_page = 1; }
  private guideOpened() { const g = this.g; if (this.has('scare1') && !this.has('scare1_seen')) { this.set('scare1_seen'); this.clue('guide_hand'); g.note('Somebody has corrected my field guide. The kettle is where I left it. The door was barred.', 'story'); this.g.emit('quiet', { id: 1 }); } }

  // ---------------------------------------------------------------- saving
  save(): any { return JSON.parse(JSON.stringify({ f: this.f, clues: this.clues, docs: this.docs, pins: this.pins, links: this.links, pos: this.pos, tr: this.tr, said: this.said_, met: this.met, seen: this.seen, q: this.q, crate: this.crate.s, forest: this.forest, flood: this.flood, ida: this.ida, objs: this.objs, broken: this.broken, bury: this.bury, ring: this.ring, scares: this.scares, drugged: this.drugged, people: this.people.save() })); }
  load(d: any) { d = JSON.parse(JSON.stringify(d)); this.f = d.f; this.clues = d.clues; this.docs = d.docs; this.pins = d.pins; this.links = d.links; this.pos = d.pos; this.tr = d.tr; this.said_ = d.said; this.met = d.met; this.seen = d.seen; this.q = d.q; this.crate.s = d.crate; this.forest = d.forest; this.flood = d.flood; this.ida = d.ida; this.objs = d.objs; this.broken = d.broken; this.bury = d.bury; this.ring = d.ring; this.scares = d.scares; this.drugged = d.drugged; this.people.load(d.people); this.talk = null; this.ended = null; /* books written before a question could be asked twice */ if (this.has('wick_shut')) this.unsay('wick', 'accuse'); if (!this.knows('maren_confess')) this.unsay('maren', 'call'); if (!this.has('pell_out')) this.unsay('maren', 'pell_in'); }
}
export { DOCS, CLUES, CLUE, QUESTIONS, ITEMS, monthIdx, sunTimes, hash2, lerp, smooth, warmth, wrapPi, yawTo };
export type { Topic };
