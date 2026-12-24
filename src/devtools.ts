import * as THREE from 'three';
import { noInput } from './game';
import type { Game } from './game';
import type { World } from './world/world';
import type { Renderer } from './render/renderer';
import type { View } from './render/view';
import { yawTo } from './core/math';
/** A bench for looking at things: any place, any hour, any weather, without playing up to it. Only in the development build. */
export function tools(src: () => { g: Game; v: View; R: Renderer; w: World }): any {
  let g = src().g, v = src().v, R = src().R, w = src().w, at0 = g.weather.at.bind(g.weather); const sync = () => { const s = src(); if (s.g !== g) { at0 = s.g.weather.at.bind(s.g.weather); } g = s.g; v = s.v; R = s.R; w = s.w; };
  const D: any = { reset() { g.fires.length = 0; g.lamp = g.torch = false; g.barkLeft = 0; g.hand = 'hands'; g.aim = 0; g.busy = null; v.hands.compass = false; g.base.lamp = false; g.base.stove.stage = 'out'; }, get g() { return g; }, get v() { return v; }, get R() { return R; }, get w() { return w; }, THREE, t: [] as number[], cap: '', wx: {} as any,
  time(t: number) { g.time = t; (g as any).hrs = Math.floor(t); g.refresh(0); }, sky(o: any) { D.wx = o; g.weather.at = (t: number) => ({ ...at0(t), ...D.wx }); g.refresh(0); },
  pt(s: string, p: any, y?: number, z?: number): number[] { return typeof p === 'string' ? w.solids.pt(s, p) : w.solids.byId[s].w(p, y!, z!); },
  put(x: number, z: number, y?: number) { g.p.put(x, z, g.p.yaw, y); if (y !== undefined) g.p.y = y; g.p.zone = w.solids.zoneAt(x, g.p.y + 0.9, z); g.p.cave = w.caveAt(x, g.p.y + 0.4, z); g.refresh(0); }, look(x: number, y: number, z: number) { const p = g.p; p.yaw = yawTo(p.x, p.z, x, z); p.pitch = Math.atan2(y - p.y - p.eye, Math.hypot(x - p.x, z - p.z)); },
  /** Runs the simulation and the view together. */
  run(sec: number, dt = 0.05, inp: any = {}) { for (let i = 0; i < sec / dt; i++) { g.step(dt, { ...noInput(), ...inp }); (v as any).t += 0; v.herd.update(R.camera, dt); } },
  frames(n: number, dt = 0.03, step = false, inp: any = {}) { const s = R.sky0; void s; const e = [w && g.wx.leaf, g.wx.autumn, g.wx.snow].map((x) => x.toFixed(2)).join(); if (D.cap !== e) { D.cap = e; const k = (v as any).weather(); R.lastCap = { leaf: k.leaf, autumn: k.autumn, snow: k.snow }; R.capQueue = 0; R.atmos.apply(k, 0, 0, 0, false, 0); R.veg.captureAll(); } let ms = 0; for (let i = 0; i < n; i++) { const a = performance.now(); if (step) g.step(dt, { ...noInput(), ...inp }); if (i === 0) { v.frame(dt); R.atmos.apply((v as any).sky, 0, (v as any).lum, R.inside, false, R.canopyHere()); R.post.reset = true; } v.frame(dt); R.gl.getContext().finish(); ms = performance.now() - a; } return { ...R.stats, ms: Math.round(ms), expo: +R.atmos.expo.toFixed(2) }; },
  still() { g.fauna.step = () => {}; g.fauna.a = []; g.fauna.dead = []; }, beast(k: number, x: number, z: number, o: any = {}) { const a: any = { id: 9000 + g.fauna.a.length, k, x, y: w.terrain.height(x, z), z, yaw: 0, v: 0, phase: 0.3 * g.fauna.a.length, hp: 1, hunger: 0, born: -99, sex: 'f', grp: -1, st: 'idle', aware: 0, look: 0, pose: 'stand', size: 1, alt: 0, lame: 0, tag: '', near: true, ...o }; g.fauna.a.push(a); return a; },
  man(id: string, x: number, z: number, o: any = {}) { const p: any = (g.story.people.l as any)[id]; Object.assign(p, { here: true, hidden: false, x, z, y: w.terrain.height(x, z), v: 0, pose: 'stand', to: null, lamp: false, look: 0, yaw: 0, ...o }); g.story.people = Object.assign(Object.create(Object.getPrototypeOf(g.story.people)), g.story.people); (g.story.people as any).step = () => {}; return p; } };
  const reset = D.reset; D.reset = () => { sync(); reset(); }; D.sync = sync; return D;
}
