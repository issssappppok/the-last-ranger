/** The smallest test runner that will do. Names must never give the story away: they end up in the public report. */
declare const process: { env: Record<string, string | undefined> };
export interface Result { suite: string; name: string; ok: boolean; ms: number; info: string; }
type Fn = () => string | void | Promise<string | void>;
const list: [string, Fn][] = [];
export const test = (name: string, fn: Fn) => { list.push([name, fn]); };
export function ok(c: unknown, msg: string): asserts c { if (!c) throw new Error(msg); }
export function eq<A>(a: A, b: A, msg: string) { if (a !== b) throw new Error(`${msg}: got ${String(a)}, wanted ${String(b)}`); }
/** The driver answers '' when something worked, and says why when it did not. */
export function must(why: string, what = '') { if (why) throw new Error((what ? what + ': ' : '') + why); }
export async function go(suite: string, filter = '') {
  const out: Result[] = []; for (const [name, fn] of list) {
    if (filter && !name.includes(filter)) continue; const t = performance.now(); let info = '', good = true; try { info = (await fn()) || ''; } catch (e: any) { good = false; info = process.env.TRACE ? e.stack : e.message; }
    const r = { suite, name, ok: good, ms: Math.round(performance.now() - t), info }; out.push(r); console.log(`${good ? '  ok  ' : ' FAIL '} ${String(r.ms).padStart(6)} ms  ${name}${info ? '  (' + info + ')' : ''}`);
  }
  console.log('@@' + JSON.stringify(out));
}
