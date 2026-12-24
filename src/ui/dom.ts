/** A few lines of DOM so the panels can stay readable. `h('button.word', {onclick}, 'Text')`, `h('.row', null, …)` for a div. */
export type Kid = Node | string | number | null | undefined | false | Kid[];
export type Props = Record<string, any> | null;
export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Props, ...kids: Kid[]): T {
  const [name, ...cls] = sel.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const k in props ?? {}) { const v = props![k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') { if (v) e.className += (e.className ? ' ' : '') + v; } else if (k === 'style') e.style.cssText = v; else if (k in e && typeof v !== 'string') (e as any)[k] = v; else e.setAttribute(k, v === true ? '' : String(v)); }
  add(e, kids); return e as T;
}
export function add(e: Element, kids: Kid[]) { for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(e, k); else e.append(k instanceof Node ? k : String(k)); } return e; }
export const clear = <T extends Element>(e: T): T => { while (e.firstChild) e.firstChild.remove(); return e; };
/** A word that can be pressed. */
export const btn = (t: Kid, fn: (e: Event) => void, props: Props = null) => { const b = h<HTMLButtonElement>('button', { type: 'button', ...props }, t); b.addEventListener('click', (e) => { if (b.getAttribute('aria-disabled') === 'true') return; fn(e); }); return b; };
/** A canvas that is sharp on this screen, with a context in CSS pixels. */
export function canvas(w: number, hh: number, max = 2): [HTMLCanvasElement, CanvasRenderingContext2D, number] { const k = Math.min(max, Math.max(1, window.devicePixelRatio || 1)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); c.style.width = w + 'px'; c.style.height = hh + 'px'; const x = c.getContext('2d')!; x.scale(k, k); return [c, x, k]; }
export const vis = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on; };
