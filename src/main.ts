import { clamp, damp, smooth, wrapPi, yawTo } from './core/math';
import { dateOf, shortDate } from './core/cal';
import { packJSON, unpackJSON } from './core/lz';
import { Game, Opts, defaultOpts, noInput } from './game';
import { PLACES } from './world/layout';
import { World } from './world/world';
import { QUALITY, Renderer } from './render/renderer';
import { View } from './render/view';
import { photograph } from './render/photos';
import { Sound } from './audio/sound';
import { Controls } from './ui/input';
import { Settings, merge } from './ui/settings';
import { Meta, Saves } from './ui/saves';
import { Host, UI } from './ui/ui';
import { btn, h } from './ui/dom';
import { death, ending, pause, title } from './ui/menus';

const breathe = () => new Promise<void>((ok) => { let done = false; const go = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); });
/** Where the first page looks out, and when. */
const SCENES: { t: number; x: number; z: number; to: [number, number, number]; wx?: any }[] = [
  { t: 31 * 24 + 7.35, x: 71, z: 470, to: [398, 9, 590] }, { t: 5 * 24 + 18.9, x: 116, z: -6, to: [-262, 170, -737] }, { t: 40 * 24 + 15.3, x: -64, z: 152, to: [-44, 28, 118] },
];
/** Set when the page goes while a year is running. */
const ON = 'last-ranger/on';
export class App implements Host {
  s: Settings; ctl: Controls; ui: UI; sound: Sound; w!: World; R!: Renderer; v!: View; g!: Game; playing = false; seed = 0; private box: HTMLElement; private cv!: HTMLCanvasElement; private want: { slot: string; cb?: () => void } | null = null; private last = 0; private ft: number[] = []; private slow = 0; private upT = 4; private upGap = 4; private autoT = 0; private zone = ''; private soon = -1; private lastSave = 0; private scene = 0; private sceneYaw = 0; private jsMs = 0; private pics = new Map<string, HTMLCanvasElement | null>(); private bad = 0; private overT = 0; private busyLoad = false; private fpsT = 0; private frames = 0; private yawT = 0; quality = 'medium'; private settle = 0;
  constructor(root: HTMLElement) {
    this.s = merge(Saves.settings()); Saves.keepSettings(this.s); /* as found, so nothing is written yet */ this.box = h('div', { id: 'view', tabindex: '-1' }); root.append(this.box); this.ctl = new Controls(this.box, this.s); this.sound = new Sound(this.s); this.ui = new UI(this, root);
    addEventListener('resize', () => this.fit()); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.sound.sleep(true); if (this.playing) { this.quick(); if (!this.ui.layers.length) this.pause(); } } else this.sound.sleep(false); }); addEventListener('pagehide', () => { this.quick(); if (this.playing && !this.g.over && !this.g.story.ended) try { sessionStorage.setItem(ON, String(Date.now())); } catch { /* then the first page it is */ } }); const wake = () => this.sound.start(); for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, wake, true); /* which of these counts as permission to make sound depends on the browser */ try { (window as any).claude?.hot?.snapshot?.(() => { if (!this.playing || this.g.over) return { page: null }; this.quick(); const page = packJSON(this.g.save()); return page.length < 2e5 ? { page } : { page: null, auto: true }; /* a long year does not fit through there; the autosave knows it too */ }); } catch { /* not in that kind of window */ }
  }
  // ------------------------------------------------------------------ getting there
  private cover: { el: HTMLElement; p: HTMLElement; bar: HTMLElement } | null = null;
  private show(text: string, k: number) { if (!this.cover) { const p = h('p'), bar = h('i'); this.cover = { p, bar, el: h('div', { id: 'load', style: 'z-index:60;pointer-events:auto' }, h('h1', null, 'THE LAST RANGER'), p, h('.ln', null, bar)) }; this.ui.root.append(this.cover.el); } this.cover.p.textContent = text; this.cover.bar.style.width = `${Math.round(k * 100)}%`; }
  private hide() { const c = this.cover; if (!c) return; this.cover = null; c.el.style.opacity = '0'; c.el.style.pointerEvents = 'none'; setTimeout(() => c.el.remove(), 1300); }
  private pickQuality(): string { if (this.s.quality !== 'auto') return this.s.quality; const c = document.createElement('canvas').getContext('webgl2'); if (!c) return 'low'; let n = ''; try { const e = c.getExtension('WEBGL_debug_renderer_info'); n = String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)); } catch { /* not told */ } c.getExtension('WEBGL_lose_context')?.loseContext(); if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 'low'; if (/mali|adreno|powervr|apple gpu/i.test(n) && matchMedia('(pointer: coarse)').matches) return 'low'; if (/rtx|radeon rx|radeon pro|apple m[1-9]|geforce gtx 1[06]|arc/i.test(n)) return 'high'; return 'medium'; }
  /** claude.ai puts a new version of the page in place of the old one while somebody is walking about in it. They should find themselves where they were. */
  private swapped() { try { const t = +(sessionStorage.getItem(ON) ?? 0); sessionStorage.removeItem(ON); return !!(window as any).claude?.hot && Date.now() - t < 120000; } catch { return false; } }
  async boot(data: any) {
    this.show('Unfolding the map', 0.01); await breathe(); const probe = document.createElement('canvas').getContext('webgl2'); if (!probe) { this.show((window as any).rangerApp ? 'This needs a graphics chip with WebGL 2, and this computer does not offer one here.' : 'This needs WebGL 2, and this browser does not offer it here.', 0); return; } probe.getExtension('WEBGL_lose_context')?.loseContext(); let page: any = null; try { page = data?.page ? unpackJSON(data.page) : data?.auto ? Saves.read('auto') : null; } catch { page = null; } await this.build(page?.seed ?? 1987); if (page) this.start(page.opts, page); else { this.toTitle(); if (this.swapped()) await this.loadSlot('auto'); } if (this.playing) this.pause(); /* nobody has a hand on the mouse yet */ this.last = performance.now(); this.hide(); requestAnimationFrame((t) => this.loop(t));
  }
  /** The land, and the machine that shows it. */
  private async build(seed: number, keepWorld = false) {
    this.busyLoad = true; this.quality = this.pickQuality(); if (!keepWorld || !this.w) { this.w = new World(seed, undefined, true); for (const [p, l] of this.w.stages()) { this.show(l, 0.55 * p); await breathe(); } } this.seed = seed; if (this.R) { this.R.gl.dispose(); if (!this.R.gl.getContext().isContextLost()) this.R.gl.forceContextLoss(); this.cv.remove(); } this.pics.clear();
    this.cv = document.createElement('canvas'); this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; this.box.append(this.cv); this.cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (this.busyLoad) return; this.lost(); }); this.R = new Renderer(this.cv, this.w, this.quality, true); for (const [p, l] of this.R.stages()) { this.show(l, 0.55 + 0.4 * p); await breathe(); } this.v = new View(this.R); this.fit(); this.show('Waking the valley', 0.96); await breathe(); await this.warm(); this.busyLoad = false; this.settle = 0;
  }
  /** Every shader made ready behind the loading screen, so that nothing stutters the first time it rains or a deer steps out. */
  private spare: unknown = null;
  private async warm() { try { const g = new Game(defaultOpts('story'), this.seed, undefined, this.w); g.paused = true; g.refresh(0); this.v.bind(g); const [a, b] = (this.spare = this.v.spares()); this.R.scene.add(a); this.R.shadowScene.add(b); await Promise.race([this.R.warm(), new Promise((r) => setTimeout(r, 15000))]); this.R.scene.remove(a); this.R.shadowScene.remove(b); } catch (e) { console.error(e); } }
  private async lost() { const save = this.playing ? this.g.save() : null; this.show('The picture went. Drawing it again.', 0.5); try { await this.build(this.seed, true); if (save) this.start(save.opts, save); else this.toTitle(); } catch (e) { console.error(e); } this.hide(); }
  private fit() { if (!this.R) return; const w = Math.max(320, innerWidth), hh = Math.max(180, innerHeight), d = Math.min(devicePixelRatio || 1, this.quality === 'ultra' ? 2 : this.quality === 'high' ? 1.5 : 1.25); this.R.resize(w, hh, d); }
  toTitle() { this.playing = false; this.ui.layers.length && this.ui.closeAll(); this.scene = new Date().getDate() % SCENES.length; const S = SCENES[this.scene], g = (this.g = new Game(defaultOpts('story'), this.seed, undefined, this.w)); g.time = S.t; (g as any).hrs = Math.floor(S.t); g.p.put(S.x, S.z, 0); g.p.yaw = this.sceneYaw = yawTo(S.x, S.z, S.to[0], S.to[2]); g.p.pitch = Math.atan2(S.to[1] - g.p.y - 1.65, Math.hypot(S.to[0] - S.x, S.to[2] - S.z)) + 0.05; g.paused = true; g.refresh(0); g.fauna.step(0, 0.02, g.ctx()); this.v.bind(g); this.v.hands.hide = 1; this.v.lowerHands(true); this.apply(); this.ui.bind(g); this.sound.bind(g, true); this.ui.open(title(this.ui, this)); }
  async newYear(o: Opts, seed: number) { if (this.busyLoad) return; if (seed !== this.seed) { this.show('Another year', 0.01); await breathe(); this.ui.layers.forEach((l) => (l.fixed = false)); await this.build(seed); this.hide(); } this.start(o, null, true); }
  async loadSlot(slot: string) { if (this.busyLoad) return; const d = Saves.read(slot); if (!d) return; if (d.seed !== this.seed) { this.show('Finding the page', 0.01); await breathe(); await this.build(d.seed); this.hide(); } try { this.start(d.opts, d); } catch (e) { console.error(e); this.toTitle(); this.ui.think('That page cannot be read.'); } }
  private start(o: Opts, d: any, card = false) {
    this.ui.layers.forEach((l) => (l.fixed = false)); const g = new Game(o, this.seed, undefined, this.w); if (d) g.load(d); this.g = g; this.playing = true; this.overT = 0; this.zone = g.p.zone?.id ?? ''; this.autoT = 0; this.soon = -1; this.ctl.crouch = false; this.v.bind(g); this.v.lowerHands(false); this.ui.closeAll(true); this.ui.bind(g); this.sound.bind(g, false); if (card) this.card(); this.apply();
    g.on('woke', () => this.saveSoon('woke')); g.on('rested', (e) => { if (e.h > 0.9) this.saveSoon('rest'); }); g.on('quest', () => this.saveSoon('quest')); g.on('built', () => this.saveSoon('built')); g.on('death', () => { this.overT = 0; if (g.opts.mode === 'unforgiving') Saves.drop('auto'); this.want = null; this.soon = -1; }); g.on('ending', () => { this.overT = 0; this.want = null; this.soon = -1; });
  }
  /** Three lines, and then the wood. */
  private card() { const l = ['1 April 1987', 'The District\'s last man at Aldermere was Elias Voss. He has been missing since November.', 'You have signed for a year.']; const el = h('.last', { role: 'dialog', style: 'animation:none' }, h('.in', null, h('h1', null, l[0]), l.slice(1).map((t, i) => h('p', { style: `animation-delay:${0.8 + i * 1.8}s` }, t)), h('.list', { style: 'opacity:0;animation:in 1s 4.2s both' }, btn('Get down from the truck', () => this.ui.close('card'))))); el.addEventListener('pointerdown', () => el.querySelectorAll<HTMLElement>('p,.list').forEach((q) => (q.style.animationDelay = '0s'))); this.ui.open({ el, name: 'card', pause: 'always' }); this.ui.focusTop(); }
  leave(save = true) { if (save && this.playing && !this.g.over && !this.g.story.ended) this.quick(true); this.ui.layers.forEach((l) => (l.fixed = false)); this.ui.closeAll(true); this.toTitle(); }

  // ------------------------------------------------------------------ what the interface asks for
  apply() { const s = this.s, v = this.v; if (!v) return; Object.assign(v.com, { bob: s.bob, fov: s.fov, gamma: s.gamma, shake: s.shake, flash: s.flash, grain: s.grain ? 0.012 : 0 }); const q = this.s.quality === 'auto' ? this.quality : this.s.quality; if (QUALITY[q] && this.R.q !== QUALITY[q]) { this.quality = q; this.R.applyQuality(q); this.fit(); this.settle = 0; } if (!s.dyn) this.R.setScale(this.R.q.scale); this.ui.text(); this.sound.apply(); this.ui.mode(); this.keep(); }
  keep() { Saves.keepSettings(this.s); } pause() { if (this.playing && !this.ui.layers.some((l) => l.name === 'menu')) this.ui.open(pause(this.ui, this)); } compass() { this.v.hands.compass = !this.v.hands.compass; } snd(id: string) { this.sound.ui(id); } birds() { return this.sound.birds; }
  photo(k: string) { if (!this.pics.has(k)) { let c: HTMLCanvasElement | null = null; try { c = photograph(k, this.R, this.v, this.cv); } catch (e) { console.error(e); } this.pics.set(k, c); } return this.pics.get(k)!; }
  endingSeen(id: string) { const s = this.s as any, l: string[] = (s.hinted.ends ? String(s.hinted.ends).split(',') : []); if (!l.includes(id)) l.push(id); s.hinted.ends = l.join(); this.keep(); return l.length === 7 ? 'all of them' : l.length === 1 ? 'one' : String(['', '', 'two', 'three', 'four', 'five', 'six'][l.length]); }
  /** A few words for where I am. */
  whereAt(): string { const g = this.g, p = g.p; if (p.zone?.id === 'cabin') return 'At the Post'; let b = PLACES[0], bd = 1e9; for (const q of PLACES) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = q; } } if (bd < 45) return `At ${b.name}`; const a = ((Math.atan2(p.x - b.x, -(p.z - b.z)) * 57.2958) + 360) % 360, dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a / 45) % 8]; return bd < 160 ? `Near ${b.name}` : `${dir[0].toUpperCase() + dir.slice(1)} of ${b.name}`; }

  // ------------------------------------------------------------------ keeping the page
  saveSoon(why: string) { void why; if (this.soon < 0) this.soon = 1.2; }
  saveTo(slot: string, cb?: () => void) { this.want = { slot, cb }; }
  private meta(slot: string, pic?: string): Meta { const g = this.g, w = this.whereAt(); return { slot, date: dateOf(g.time).name, day: g.day, mode: g.opts.mode, where: w[0].toLowerCase() + w.slice(1), real: Math.round(g.real), at: Date.now(), pic }; }
  private quick(quiet = false) { if (!this.playing || this.g.over || this.g.story.ended || this.busyLoad) return; try { Saves.write('auto', this.g.save(), this.meta('auto', Saves.metas().auto?.pic)); } catch (e) { console.error(e); } void quiet; }
  /** Straight after a frame has been drawn, so the picture is still there to copy. */
  private write() { const q = this.want; if (!q) return; this.want = null; let pic: string | undefined; try { const c = document.createElement('canvas'); c.width = 288; c.height = 162; const x = c.getContext('2d')!, W = this.cv.width, H = this.cv.height, k = Math.min(W / 16, H / 9); x.drawImage(this.cv, (W - k * 16) / 2, (H - k * 9) / 2, k * 16, k * 9, 0, 0, 288, 162); pic = c.toDataURL('image/jpeg', 0.72); } catch { pic = undefined; } const ok = Saves.write(q.slot, this.g.save(), this.meta(q.slot, pic)); if (!ok && Saves.durable()) this.ui.aside('save', 'No room left to keep the page', 1, true); this.lastSave = performance.now(); q.cb?.(); }

  // ------------------------------------------------------------------ the loop
  private loop(now: number) {
    requestAnimationFrame((t) => this.loop(t)); if (this.busyLoad || !this.g) { this.last = now; return; } const raw = now - this.last; this.last = now; if (raw <= 0) return; const dt = Math.min(0.1, raw / 1000), j0 = performance.now(); try { this.tick(dt); this.bad = 0; } catch (e) { if (this.bad++ < 3) console.error(e); if (this.bad === 40) this.ui.think('Something in the machine keeps failing. The last page is safe.'); } this.jsMs += performance.now() - j0; this.meter(raw, dt);
  }
  tick(dt: number) {
    const g = this.g, c = this.ctl, p = g.p, { inp, lx, ly } = c.poll(dt); if (this.playing) {
      const free = c.mode === 'game' && !g.over && g.busy?.kind !== 'sleep'; if (free) p.look(lx, ly); const can = free && !g.busy && ['bow', 'rifle', 'glasses'].includes(g.hand) && c.held.has('aim'); g.aim = damp(g.aim, can ? 1 : 0, can ? (g.hand === 'glasses' ? 9 : 4.2 * (0.45 + 0.55 * g.body.steady())) : 11, dt); if (g.aim < 0.002) g.aim = 0; if (can) { inp.run = false; inp.mx *= 0.5; inp.mz *= 0.5; } g.step(dt, free ? inp : noInput());
      const z = p.zone?.id ?? ''; if (z !== this.zone) { this.zone = z; if (z === 'cabin' && performance.now() - this.lastSave > 45000) this.saveSoon('home'); } if (!g.paused) this.autoT += dt; if (this.autoT > 240) { this.autoT = 0; this.saveSoon('time'); } if (this.soon > 0 && !g.over && !g.story.ended) { this.soon -= dt; if (this.soon <= 0) { if (g.busy || g.story.talk || g.choice) this.soon = 0.5; else { this.soon = -1; this.want = { slot: 'auto' }; } } } if (g.over || g.story.ended) { this.overT += dt; if (this.overT > (g.over ? 3.2 : 1.6) && !this.ui.layers.some((l) => l.fixed)) this.ui.open(g.over ? death(this.ui, this) : ending(this.ui, this)); }
    } else { this.yawT += dt; p.yaw = wrapPi(this.sceneYaw + 0.09 * Math.sin(this.yawT * 0.045)); g.time = SCENES[this.scene].t + this.yawT * 0.0009; g.refresh(dt); g.fauna.step(dt, dt * 0.0009, g.ctx()); }
    this.v.frame(dt); if (this.want && this.playing) this.write(); this.ui.frame(dt); this.sound.frame(dt, this.v);
  }
  /** Keeps the frame time inside what the machine can do, and remembers what did not work. */
  private meter(raw: number, dt: number) {
    if (raw < 400) this.ft.push(raw); this.frames++; this.fpsT += raw; if (this.ft.length >= 30) { const a = [...this.ft].sort((x, y) => x - y), m = a.slice(3, 27).reduce((x, y) => x + y, 0) / 24; this.ft.length = 0; const R = this.R; if (this.s.dyn) { if (m > 18.6) { this.slow++; if (this.slow > (this.settle < 6 ? 0 : 1)) { const k = clamp(Math.sqrt(16.9 / m), 0.72, 0.96); if (R.scale <= R.q.min + 0.01) this.lowest(m); R.setScale(Math.min(R.scale - 0.05, R.scale * k)); this.slow = 0; if (this.upT < 1.5) this.upGap = Math.min(60, this.upGap * 2); this.upT = this.upGap; } } else { this.slow = 0; if (m < 17.6) { this.upT -= 0.5; if (this.upT <= 0 && R.scale < R.q.scale - 0.01) { R.setScale(R.scale + 0.05); this.upT = this.upGap; } } } } this.settle++; } if (this.fpsT > 500) { if (this.s.fps) { const st = this.R.stats; this.ui.fps(`${(1000 * this.frames / this.fpsT).toFixed(0)} fps  ${(this.fpsT / this.frames).toFixed(1)} ms  js ${(this.jsMs / this.frames).toFixed(1)}\n${this.quality} ${this.R.post.w}x${this.R.post.h}  ${st.calls} calls  ${(st.tris / 1000).toFixed(0)}k tris`); } this.meterOut = { fps: 1000 * this.frames / this.fpsT, js: this.jsMs / this.frames, scale: this.R.scale, q: this.quality }; this.frames = 0; this.fpsT = 0; this.jsMs = 0; } void dt;
  }
  meterOut = { fps: 0, js: 0, scale: 1, q: '' }; private low = 0;
  /** Already as small as it goes and still late: step the whole preset down, if the choice was left to us. */
  private lowest(m: number) { if (this.s.quality !== 'auto' || m < 22) return; if (++this.low < 4) return; this.low = 0; const l = ['low', 'medium', 'high', 'ultra'], i = l.indexOf(this.quality); if (i > 0) { this.quality = l[i - 1]; this.R.applyQuality(this.quality); this.fit(); } }
}
void smooth; void shortDate;
