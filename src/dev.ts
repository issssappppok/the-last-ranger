import { Game, defaultOpts } from './game';
import { World } from './world/world';
import { Renderer } from './render/renderer';
import { View } from './render/view';
import { tools } from './devtools';
/** A bench for looking at things: any place, any hour, any weather, without playing up to it. */
const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; document.body.append(cv); document.body.style.margin = '0';
const T0 = performance.now(), w = new World(1987), T1 = performance.now(), q = new URLSearchParams(location.search).get('q') || 'high', R = new Renderer(cv, w, q); R.resize(innerWidth, innerHeight, 1); const T2 = performance.now(), v = new View(R); const g = new Game(defaultOpts('ranger'), 1987, () => {}, w); v.bind(g); const T3 = performance.now();
const D = tools(() => ({ g, v, R, w })); D.t = [T1 - T0, T2 - T1, T3 - T2]; (window as any).DEV = D; (window as any).READY = true;
