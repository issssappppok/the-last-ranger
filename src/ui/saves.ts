import { packJSON, unpackJSON } from '../core/lz';
/** One page of the year, folded small. Browsers may refuse to keep it; then it lives in memory and can be carried out by hand. */
export interface Meta { slot: string; date: string; day: number; mode: string; where: string; real: number; at: number; pic?: string; /** when this browser last wrote it down */ kept?: number; }
export const SLOTS = ['auto', '1', '2', '3'];
const K = 'last-ranger/'; const mem = new Map<string, string>(); let ok: boolean | null = null;
const get = (k: string): string | null => { try { return localStorage.getItem(K + k) ?? mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } };
/* A second copy of everything lies in the browser's other store. Either of the two can lose things: a private window, a cleaning
   tool, a crash in the wrong second. What one has lost, the other brings back when the game starts (`Saves.wake`). */
let kv: Promise<IDBDatabase | null> | null = null;
const base = (ms = 5000) => (kv ??= new Promise<IDBDatabase | null>((d) => { const no = () => d(null); if (typeof indexedDB === 'undefined') { no(); return; } setTimeout(no, ms); try { const r = indexedDB.open('last-ranger', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); d(r.result); }; r.onerror = no; r.onblocked = no; } catch { no(); } }));
const twin = (f: (s: IDBObjectStore) => void) => { void base().then((b) => { if (!b) return; try { f(b.transaction('kv', 'readwrite').objectStore('kv')); } catch { /* it has been closed */ } }); };
/** All of it, and whether it is all: a store that answers too slowly may hold more than it has told, and must not be written over. */
const twins = (b: IDBDatabase, ms: number) => new Promise<{ m: Map<string, string>; whole: boolean }>((d) => { const m = new Map<string, string>(), part = () => d({ m, whole: false }); setTimeout(part, ms); try { const c = b.transaction('kv').objectStore('kv').openCursor(); c.onsuccess = () => { const q = c.result; if (!q) { d({ m, whole: true }); return; } m.set(String(q.key), String(q.value)); q.continue(); }; c.onerror = part; } catch { part(); } });
const put = (k: string, v: string): boolean => { mem.set(k, v); twin((s) => s.put(v, k)); try { localStorage.setItem(K + k, v); return true; } catch { return false; } };
const cut = (k: string) => { mem.delete(k); twin((s) => s.delete(k)); try { localStorage.removeItem(K + k); } catch { /* nothing kept there */ } };
/** A short sum over the text, so that one wrong letter is noticed. */
const sum = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const age = (t: string | null | undefined): number => { try { const m = JSON.parse(t ?? 'null'); return m ? +(m.kept ?? m.at ?? 1) : 0; } catch { return 0; } };
let as = '';
export const Saves = {
  /** Compares the two copies before the game starts and mends whichever is behind. A page that was torn out stays out. */
  async wake(): Promise<void> {
    const mine = get('settings'), ms = mine ? 5000 : 8000 /* nothing here: either the first visit, or all of it has been lost, and then it is worth waiting */, b = await base(ms); if (!b) return; ok = this.durable() || true; const { m: T, whole } = await twins(b, ms), theirs = T.get('settings'); if (theirs && (!mine || age(theirs) > age(mine))) put('settings', theirs); else if (whole && mine && (!theirs || age(mine) > age(theirs))) twin((q) => q.put(mine, 'settings'));
    for (const s of SLOTS) {
      const gone = Math.max(+(get('gone/' + s) ?? 0), +(T.get('gone/' + s) ?? 0)), here = get('save/' + s) ? age(get('meta/' + s)) : 0, there = T.has('save/' + s) ? age(T.get('meta/' + s)) : 0;
      if (Math.max(here, there) <= gone) { if (here || there) { cut('save/' + s); cut('meta/' + s); } } else if (there > here) { put('save/' + s, T.get('save/' + s)!); put('meta/' + s, T.get('meta/' + s)!); } else if (whole && here > there) { twin((q) => { q.put(get('save/' + s), 'save/' + s); q.put(get('meta/' + s), 'meta/' + s); }); }
    }
  },
  /** Does this browser keep things between visits? */
  durable(): boolean { if (ok !== null) return ok; try { localStorage.setItem(K + 'probe', '1'); ok = localStorage.getItem(K + 'probe') === '1'; localStorage.removeItem(K + 'probe'); } catch { ok = false; } return ok!; },
  settings(): any { try { return JSON.parse(get('settings') ?? 'null'); } catch { return null; } },
  /** Kept only once something has been changed: a browser that said "nothing here" by mistake must not have mine written over with the usual ones. */
  keepSettings(s: any) { const t = JSON.stringify(s); if (t === as) return; const first = !as; as = t; if (!first) put('settings', JSON.stringify({ ...s, at: Date.now() })); },
  metas(): Record<string, Meta> { const o: Record<string, Meta> = {}; for (const s of SLOTS) { try { const m = JSON.parse(get('meta/' + s) ?? 'null'); if (m && get('save/' + s)) o[s] = m; } catch { /* a torn page */ } } return o; },
  /** False when the browser would not keep it (it is still held in memory). */
  write(slot: string, data: any, meta: Meta): boolean { const t = packJSON(data); cut('gone/' + slot); const a = put('save/' + slot, t), b = put('meta/' + slot, JSON.stringify({ ...meta, kept: Date.now() })); return a && b; },
  read(slot: string): any | null { const t = get('save/' + slot); if (!t) return null; try { return unpackJSON(t); } catch { return null; } }, raw(slot: string) { return get('save/' + slot); }, drop(slot: string) { cut('save/' + slot); cut('meta/' + slot); put('gone/' + slot, String(Date.now())); },
  /** A save as text that survives being mailed to yourself. */
  text(data: any, meta: Meta): string { const t = packJSON(data); return `THE LAST RANGER\n${JSON.stringify({ ...meta, pic: undefined, sum: sum(t) })}\n${t.replace(/(.{100})/g, '$1\n')}\nEND`; },
  parse(t: string): { data: any; meta: Meta } | null { try { const m = t.replace(/\r/g, '').replace(/^[> \t]+/gm, '').match(/THE LAST RANGER\s*\n([^\n]+)\n([\s\S]+)\n\s*END\s*(?:\n|$)/); if (!m) return null; const meta = JSON.parse(m[1]), body = m[2].replace(/\s+/g, ''); if (typeof meta.sum === 'number' && meta.sum !== sum(body)) return null; const data: any = unpackJSON(body); if (!data || typeof data.seed !== 'number' || !data.p || !data.story) return null; return { data, meta }; } catch { return null; } },
};
