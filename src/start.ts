import { App } from './main';
import { tools } from './devtools';
import { Saves } from './ui/saves';
declare const DEV_BUILD: boolean;
/** A browser that takes its time to answer: say what is being waited for. */
const wait = async () => { const p = document.createElement('p'); p.id = 'wait'; p.textContent = 'Looking for your pages'; p.style.cssText = 'position:fixed;left:0;right:0;bottom:46%;margin:0;text-align:center;font-style:italic;color:#c6cdc2'; const t = setTimeout(() => document.body.append(p), 600); await Saves.wake().catch(() => {}); clearTimeout(t); p.remove(); };
const go = async (data: any) => { await wait(); const app = new App(document.body); if (DEV_BUILD || /[?&]dev\b/.test(location.search)) (window as any).APP = app; if (DEV_BUILD) (window as any).tools = () => ((window as any).DEV ??= tools(() => app)); app.boot(data ?? {}).catch((e) => { console.error(e); const p = document.querySelector('#load p'); if (p) p.textContent = 'It would not start here: ' + (e?.message ?? e); }); };
const hot = (window as any).claude?.hot; if (hot?.ready) hot.ready(go); else go(hot?.data);
