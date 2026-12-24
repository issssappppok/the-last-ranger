/** What the player has chosen about the machine and about themselves. Kept apart from the saves. */
export interface Settings {
  quality: string; dyn: boolean; fov: number; bob: number; shake: number; flash: number; grain: boolean; gamma: number; text: number; hud: 'off' | 'need' | 'on'; subs: boolean; arrows: boolean; plain: boolean; hints: boolean; still: boolean; sens: number; padSens: number; invert: boolean; crouchHold: boolean; runToggle: boolean; lefty: boolean; calibrated: boolean; fps: boolean;
  vol: { all: number; air: number; foley: number; voice: number; music: number }; mono: boolean; key: Record<string, string[]>; pad: Record<string, number[]>; touch: string[]; hinted: Record<string, number>;
}
export interface ActDef { id: string; name: string; key: string[]; pad: number[]; }
const a = (id: string, name: string, key: string, pad: number[] = []): ActDef => ({ id, name, key: key ? key.split(' ') : [], pad });
/** Pad numbers follow the standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 back, 9 start, 10 L3, 11 R3, 12–15 d-pad. */
export const ACTS: ActDef[] = [
  a('fwd', 'Walk forward', 'KeyW ArrowUp'), a('back', 'Walk back', 'KeyS ArrowDown'), a('left', 'Step left', 'KeyA ArrowLeft'), a('right', 'Step right', 'KeyD ArrowRight'), a('run', 'Run', 'ShiftLeft', [10]), a('crouch', 'Crouch', 'KeyC', [1]), a('jump', 'Jump', 'Space', [3]),
  a('use', 'Do it', 'KeyE Mouse0', [0]), a('next', 'Next choice', 'WheelDown KeyR', [13]), a('prev', 'Previous choice', 'WheelUp', [12]), a('aim', 'Aim or raise', 'Mouse2', [6]), a('fire', 'Loose or fire', 'Mouse0', [7]), a('hand', 'Change what I hold', 'KeyQ', [5]),
  a('pack', 'Pack', 'Tab KeyI', [2]), a('make', 'Make something', 'KeyK'), a('map', 'Map', 'KeyM', [15]), a('guide', 'Field guide', 'KeyG', [14]), a('notes', 'Notebook', 'KeyN', [8]), a('compass', 'Compass', 'KeyB', [12]), a('lamp', 'Lantern', 'KeyF', [4]), a('torch', 'Electric torch', 'KeyT', [13]), a('shout', 'Shout', 'KeyV', [11]), a('wait', 'Sit and wait', 'KeyZ'), a('menu', 'Menu', 'Escape', [9]),
];
export const ACT: Record<string, ActDef> = Object.fromEntries(ACTS.map((q) => [q.id, q]));
/** The round buttons on a touch screen, outermost first. */
export const TOUCH0 = ['use', 'crouch', 'run', 'hand', 'lamp', 'pack', 'map', 'menu'];
export const defaults = (): Settings => ({
  quality: 'auto', dyn: true, fov: 66, bob: calm() ? 0 : 0.35, shake: calm() ? 0 : 1, flash: calm() ? 0.35 : 1, grain: true, gamma: 1, text: 1, hud: 'off', subs: true, arrows: true, plain: false, hints: true, still: true, sens: 1, padSens: 1, invert: false, crouchHold: false, runToggle: false, lefty: false, calibrated: false, fps: false,
  vol: { all: 0.9, air: 1, foley: 1, voice: 1, music: 0.8 }, mono: false, key: Object.fromEntries(ACTS.map((q) => [q.id, [...q.key]])), pad: Object.fromEntries(ACTS.map((q) => [q.id, [...q.pad]])), touch: [...TOUCH0], hinted: {},
});
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
/** Old settings files keep what they know and get the rest from here. */
export function merge(o: any): Settings { const s = defaults(); if (!o || typeof o !== 'object') return s; for (const k of Object.keys(s) as (keyof Settings)[]) { if (o[k] === undefined || typeof o[k] !== typeof s[k]) continue; if (k === 'key' || k === 'pad' || k === 'vol') Object.assign(s[k], o[k]); else (s as any)[k] = o[k]; } return s; }
const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
let layout: Map<string, string> | null = null; try { (navigator as any).keyboard?.getLayoutMap?.().then((m: any) => (layout = m), () => {}); } catch { /* not offered here */ }
export function keyName(c: string): string { const m: Record<string, string> = { Mouse0: 'Left button', Mouse1: 'Middle button', Mouse2: 'Right button', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace' }; if (m[c]) return m[c]; const l = layout?.get(c); if (l) return l.toUpperCase(); return c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '); }
export const padName = (n: number) => PAD[n] ?? 'Button ' + n;
