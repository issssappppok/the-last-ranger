/** Compressed calendar: 12 months of 5 days. Day 0 is Apr 1, 1987; day 60 is Apr 1, 1988. */
export const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
export const MONTHS_LONG = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
export const YEAR_DAYS = 60;
export const LAST_DAY = 60;
export const dayOf = (month: string, day: number) => MONTHS.indexOf(month) * 5 + day - 1;
export const monthIdx = (day: number) => Math.floor(day / 5) % 12;
export interface DateInfo { day: number; m: number; d: number; name: string; year: number; hour: number; }
export function dateOf(t: number): DateInfo {
  const day = Math.floor(t / 24), m = monthIdx(day), d = day % 5 + 1;
  return { day, m, d, name: `${MONTHS_LONG[m]} ${d}`, year: day < 45 ? 1987 : 1988, hour: t - day * 24 };
}
export const shortDate = (t: number) => { const i = dateOf(t); return `${MONTHS[i.m]} ${i.d}`; };
export const clockStr = (t: number) => { const h = ((t % 24) + 24) % 24; const m = Math.floor((h - Math.floor(h)) * 60); return `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
/** Spring Mar-May, summer Jun-Aug, autumn Sep-Nov, winter Dec-Feb. */
export const seasonOf = (day: number): Season => { const m = monthIdx(day); return m <= 1 || m === 11 ? 'spring' : m <= 4 ? 'summer' : m <= 7 ? 'autumn' : 'winter'; };
/** Fraction of the year, 0 = midwinter (Jan 1). */
export const yearPhase = (t: number) => (((t / 24 - 45 + 0.5) / 60) % 1 + 1) % 1;
/** 1 in midsummer, -1 in midwinter. */
export const sunSeason = (t: number) => -Math.cos(yearPhase(t) * Math.PI * 2);
export function sunTimes(t: number) { const half = 6.1 + 2.55 * sunSeason(t); return { rise: 12.4 - half, set: 12.4 + half }; }
/** Sun direction pieces: elevation in radians and azimuth (0 = north, clockwise). */
export function sunPos(t: number): { el: number; az: number } {
  const lat = 54 * Math.PI / 180, dec = 22 * Math.PI / 180 * sunSeason(t);
  const h = (((t % 24) + 24) % 24 - 12.4) / 24 * Math.PI * 2;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(h));
  return { el, az: (az + Math.PI * 2) % (Math.PI * 2) };
}
/** Moon age 0..1 (0 = new, .5 = full): ten-day cycle, full on the 3rd of odd months. Centre is the night of the 3rd. */
export function moonAge(t: number): number { return ((((t - (2 * 24 + 24)) / 240) % 1) + 1) % 1; }
export const moonLit = (t: number) => (1 - Math.cos(moonAge(t) * Math.PI * 2)) / 2;
export function moonPos(t: number): { el: number; az: number } {
  const lat = 54 * Math.PI / 180, age = moonAge(t);
  const dec = -20 * Math.PI / 180 * sunSeason(t) * Math.cos((age - 0.5) * Math.PI * 2);
  const h = (((t % 24) + 24) % 24 - 12.4 - age * 24) / 24 * Math.PI * 2;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(h));
  return { el, az: (az + Math.PI * 2) % (Math.PI * 2) };
}
