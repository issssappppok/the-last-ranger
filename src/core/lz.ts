/** Tiny synchronous LZ77 with base64 output, for saves. Works in Node and the browser. */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function b64enc(a: Uint8Array): string {
  const out: string[] = []; let s = '';
  for (let i = 0; i < a.length; i += 3) {
    const n = (a[i] << 16) | ((a[i + 1] || 0) << 8) | (a[i + 2] || 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < a.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < a.length ? B64[n & 63] : '=');
    if (s.length > 8000) { out.push(s); s = ''; }
  }
  out.push(s); return out.join('');
}
const REV = new Uint8Array(128); for (let i = 0; i < 64; i++) REV[B64.charCodeAt(i)] = i;
export function b64dec(s: string): Uint8Array {
  s = s.replace(/[^A-Za-z0-9+/]/g, '');
  const n = Math.floor(s.length * 3 / 4), a = new Uint8Array(n); let j = 0;
  for (let i = 0; i < s.length; i += 4) {
    const v = (REV[s.charCodeAt(i)] << 18) | (REV[s.charCodeAt(i + 1)] << 12) | ((REV[s.charCodeAt(i + 2)] || 0) << 6) | (REV[s.charCodeAt(i + 3)] || 0);
    if (j < n) a[j++] = v >> 16; if (j < n) a[j++] = (v >> 8) & 255; if (j < n) a[j++] = v & 255;
  }
  return a;
}
export function lzPack(src: Uint8Array): Uint8Array {
  const n = src.length, out = new Uint8Array(n + (n >> 3) + 64); let o = 0;
  out[o++] = n & 255; out[o++] = (n >> 8) & 255; out[o++] = (n >> 16) & 255; out[o++] = (n >>> 24) & 255;
  const head = new Int32Array(1 << 15).fill(-1), prev = new Int32Array(n);
  let i = 0, flagPos = 0, bit = 8;
  const flag = (f: number) => { if (bit === 8) { flagPos = o++; out[flagPos] = 0; bit = 0; } out[flagPos] |= f << bit; bit++; };
  const H = (k: number) => ((src[k] * 2654435 ^ src[k + 1] * 40503 ^ src[k + 2] * 3001) >>> 0) & 32767;
  while (i < n) {
    let best = 0, bp = 0;
    if (i + 3 < n) {
      const h = H(i); let c = head[h], tries = 24;
      while (c >= 0 && i - c < 65535 && tries-- > 0) {
        let l = 0; const mx = Math.min(n - i, 258);
        while (l < mx && src[c + l] === src[i + l]) l++;
        if (l > best) { best = l; bp = i - c; if (l === mx) break; }
        c = prev[c];
      }
      prev[i] = head[h]; head[h] = i;
    }
    if (best >= 4) {
      flag(1); out[o++] = bp & 255; out[o++] = bp >> 8; out[o++] = best - 3;
      for (let k = 1; k < best; k++) { const q = i + k; if (q + 3 < n) { const h = H(q); prev[q] = head[h]; head[h] = q; } }
      i += best;
    } else { flag(0); out[o++] = src[i++]; }
  }
  return out.slice(0, o);
}
export function lzUnpack(a: Uint8Array): Uint8Array {
  const n = a[0] | (a[1] << 8) | (a[2] << 16) | (a[3] << 24); const out = new Uint8Array(n);
  let i = 4, o = 0, f = 0, bit = 8;
  while (o < n && i < a.length) {
    if (bit === 8) { f = a[i++]; bit = 0; }
    if ((f >> bit++) & 1) { const d = a[i] | (a[i + 1] << 8), l = a[i + 2] + 3; i += 3; for (let k = 0; k < l && o < n; k++, o++) out[o] = out[o - d]; }
    else out[o++] = a[i++];
  }
  if (o !== n) throw new Error('save data is damaged');
  return out;
}
export const packJSON = (o: unknown): string => b64enc(lzPack(new TextEncoder().encode(JSON.stringify(o))));
export const unpackJSON = (s: string): any => JSON.parse(new TextDecoder().decode(lzUnpack(b64dec(s))));
/** Run-length code for byte maps (mostly zero). */
export function rle(a: Uint8Array): string { const o: number[] = []; for (let i = 0; i < a.length;) { let j = i + 1; while (j < a.length && a[j] === a[i] && j - i < 65535) j++; const n = j - i; o.push(a[i], n & 255, n >> 8); i = j; } return b64enc(Uint8Array.from(o)); }
export function unrle(s: string, out: Uint8Array) { const a = b64dec(s); let k = 0; for (let i = 0; i + 2 < a.length; i += 3) { const n = a[i + 1] | (a[i + 2] << 8); out.fill(a[i], k, k + n); k += n; } }
/** Rising places on a map with one byte each, as short text. */
export function packCells(at: number[], v: number[]): string { const o: number[] = []; let p = 0; at.forEach((i, k) => { let d = i - p; p = i; while (d > 127) { o.push((d & 127) | 128); d = Math.floor(d / 128); } o.push(d, v[k]); }); return b64enc(Uint8Array.from(o)); }
export function openCells(s: string, f: (i: number, v: number) => void) { const a = b64dec(s); let i = 0; for (let k = 0; k < a.length;) { let d = 0, m = 1; while (a[k] & 128) { d += (a[k++] & 127) * m; m *= 128; } d += a[k++] * m; i += d; f(i, a[k++]); } }
