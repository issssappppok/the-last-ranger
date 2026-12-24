import { forge } from './forge';
const me = self as any; me.onmessage = (e: MessageEvent) => { const m = forge(e.data.key); me.postMessage({ ...m, id: e.data.id }, m.ch.map((c) => c.buffer)); };
