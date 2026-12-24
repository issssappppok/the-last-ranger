import * as THREE from 'three';
import { FS, VS_FS, rawMat } from './glsl';
import { Rng } from '../core/rng';

/** Every surface in the game is painted here at load, on the GPU or a 2D canvas. */
export const NOISE = /* glsl */`
precision highp float; varying vec2 vUv; uniform int uLayer; uniform vec2 uPx; uniform sampler2D uSrc;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float pn(vec2 p, vec2 per){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float pf(vec2 p, vec2 per){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*pn(p,per); p*=2.; per*=2.; a*=.5; p+=vec2(3.,7.); } return s; }
/** periodic cells: x = nearest distance, y = second, z = id */
vec3 cell(vec2 p, vec2 per, float j){ vec2 i=floor(p),f=p-i; vec3 r=vec3(9.,9.,0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,per); vec2 o=.5+j*(h2(c)-.5); float d=length(g+o-f); if(d<r.x){ r.y=r.x; r.x=d; r.z=h1(c+7.7); } else if(d<r.y) r.y=d; } return r; }
/** short random strokes: needles, stems, blades. returns coverage and shade */
vec2 strokes(vec2 p, vec2 per, float len, float wid, float spread, float ang){ vec2 i=floor(p),f=p-i; vec2 r=vec2(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,per); vec2 o=h2(c)*.9; float a=ang+(h1(c+3.3)-.5)*spread; vec2 d=vec2(cos(a),sin(a)); vec2 q=f-g-o; float t=clamp(dot(q,d),-len,len); float k=length(q-d*t); float s=smoothstep(wid,wid*.35,k); if(s>r.x) r=vec2(s,h1(c+9.1)); } return r; }
/** overlapping leaves */
vec4 leaves(vec2 p, vec2 per, float size){ vec2 i=floor(p),f=p-i; vec4 r=vec4(0.); float best=-1.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,per); vec2 o=h2(c+1.7); float a=h1(c+5.1)*6.283,z=h1(c+8.8); vec2 q=f-g-o; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q/size; float w=.42*(1.-q.x*q.x)*(1.-.25*q.x); float e=abs(q.y)-w; if(abs(q.x)<1.&&e<0.&&z>best){ best=z; float rib=smoothstep(.05,.0,abs(q.y))*.5+.2*smoothstep(.06,0.,abs(fract(q.x*3.+abs(q.y)*2.)-.5)); r=vec4(1.,z,smoothstep(0.,-.12,e),rib); } } return r; }
`;
const GROUND = NOISE + /* glsl */`
void main(){
  vec2 u=vUv; vec3 c=vec3(.2); float h=.5;
  float big=pf(u*4.,vec2(4.)), mid=pf(u*11.,vec2(11.)), fin=pf(u*48.,vec2(48.));
  if(uLayer==0){ // needle litter
    c=mix(vec3(.062,.046,.032),vec3(.112,.083,.055),mid); h=.3+.25*big+.12*fin;
    for(int k=0;k<4;k++){ float s=26.+float(k)*9.; vec2 n=strokes(u*s+float(k)*3.7,vec2(s),.42,.055,6.28,0.); vec3 nc=mix(vec3(.17,.118,.07),vec3(.092,.068,.046),n.y); nc=mix(nc,vec3(.24,.19,.12),step(.92,n.y)); c=mix(c,nc,n.x*.8); h+=n.x*.07; }
    vec2 t=strokes(u*7.+1.3,vec2(7.),.4,.024,6.28,0.); c=mix(c,vec3(.17,.14,.11)*(.6+t.y),t.x*step(.35,t.y)); h+=t.x*.22*step(.35,t.y);
    c=mix(c,vec3(.09,.12,.03),smoothstep(.6,.8,pf(u*6.+9.,vec2(6.)))*.5);
  } else if(uLayer==1){ // moss
    vec3 w=cell(u*6.+.5*vec2(mid,fin),vec2(6.),1.); float b=1.-smoothstep(0.,.95,w.x); h=.22+.34*b+.3*mid; vec2 st=vec2(0.);
    for(int k=0;k<3;k++){ float s=34.+float(k)*13.; vec2 n=strokes(u*s+float(k)*4.3,vec2(s),.34,.1,6.28,0.); h+=n.x*(.05+.09*n.y); st=max(st,n); }
    c=mix(vec3(.026,.033,.013),vec3(.088,.108,.034),clamp(h*1.05,0.,1.)); c=mix(c,vec3(.15,.158,.058),st.x*st.y*.55); c=mix(c,vec3(.085,.062,.03),smoothstep(.6,.78,pf(u*7.+3.,vec2(7.)))*.45); c*=.72+.55*big;
  } else if(uLayer==2){ // thatch under grass
    c=mix(vec3(.07,.064,.034),vec3(.125,.115,.058),mid); h=.35+.2*big;
    for(int k=0;k<4;k++){ float s=20.+float(k)*8.; vec2 n=strokes(u*s+float(k)*5.1,vec2(s),.48,.06,2.6,1.57); vec3 nc=mix(vec3(.085,.105,.042),vec3(.2,.178,.095),n.y); c=mix(c,nc,n.x*.75); h+=n.x*.1; }
  } else if(uLayer==3){ // peat and mud
    float r=pf(u*5.+2.,vec2(5.)); h=.35+.35*r+.12*fin; c=mix(vec3(.034,.025,.017),vec3(.082,.062,.043),r*.8+.3*fin); vec2 t=strokes(u*12.,vec2(12.),.4,.03,6.28,0.); c=mix(c,vec3(.13,.1,.065),t.x*.35); h+=t.x*.06;
  } else if(uLayer==4){ // broadleaf litter
    c=vec3(.07,.048,.03); h=.2+.1*fin; for(int k=0;k<5;k++){ float s=9.+float(k)*2.; vec4 l=leaves(u*s+float(k)*2.3,vec2(s),.62); vec3 lc=mix(vec3(.21,.105,.04),vec3(.3,.18,.075),l.y); lc=mix(lc,vec3(.13,.08,.05),step(.72,fract(l.y*7.3))); lc=mix(lc,lc*1.35,l.w*.6)*(.65+.5*l.z); c=mix(c,lc,l.x); h=mix(h,.25+float(k)*.13+.08*l.z,l.x); }
  } else if(uLayer==5){ // rock: weathered gneiss, few long fractures, lichen
    vec2 q=u+.09*vec2(pf(u*3.,vec2(3.)),pf(u*3.+5.,vec2(3.))); float a=pf(q*5.,vec2(5.)), s=pf(vec2(q.x*2.,q.y*17.),vec2(2.,17.)), g=pf(u*70.,vec2(70.));
    float r1=1.-abs(2.*pf(q*vec2(2.,3.)+1.,vec2(2.,3.))-1.), r2=1.-abs(2.*pf(q*vec2(5.,4.)+8.,vec2(5.,4.))-1.); float cr=smoothstep(.955,.995,r1)+.45*smoothstep(.965,.995,r2);
    h=.3+.32*a+.2*s+.16*g-.34*cr; c=mix(vec3(.07,.07,.069),vec3(.17,.166,.156),clamp(a*.65+.35*s+.3*(g-.5),0.,1.)); c*=1.-.6*min(cr,1.); c=mix(c,vec3(.21,.2,.185),smoothstep(.62,.8,g)*.35);
    float li=smoothstep(.57,.7,pf(u*9.+3.,vec2(9.))+.25*(g-.5)); c=mix(c,vec3(.165,.18,.125),li*.6); c=mix(c,vec3(.2,.135,.05),smoothstep(.72,.8,pf(u*15.+11.,vec2(15.)))*.5);
  } else if(uLayer==6){ // river gravel
    vec3 a=cell(u*9.,vec2(9.),.85), b=cell(u*21.+4.,vec2(21.),.9); float ra=smoothstep(.62,.0,a.x), rb=smoothstep(.62,.0,b.x); float big2=step(.45,a.z);
    h=mix(rb*.45,ra*.55+.4,big2*smoothstep(.0,.12,a.y-a.x)*step(a.x,.55)); float id=mix(b.z,a.z,step(.47,h)); vec3 pc=mix(vec3(.17,.16,.148),vec3(.33,.315,.29),id); pc=mix(pc,vec3(.25,.185,.14),step(.8,fract(id*9.7))); c=pc*(.35+.75*smoothstep(.0,.35,h))*(.85+.3*fin);
  } else { // old burn: charcoal, pale ash
    h=.3+.3*mid+.15*fin; c=mix(vec3(.028,.026,.026),vec3(.085,.08,.076),mid); vec3 w=cell(u*16.,vec2(16.),1.); float k=step(.62,w.z)*smoothstep(.42,.3,w.x); c=mix(c,vec3(.014),k); h+=k*.2; c=mix(c,vec3(.24,.23,.215),smoothstep(.6,.8,pf(u*8.+4.,vec2(8.)))*.5);
  }
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(h,0.,1.));
}`;
const NORMAL = NOISE + /* glsl */`
uniform float uStr;
void main(){ float l=texture2D(uSrc,vUv-vec2(uPx.x,0.)).a,r=texture2D(uSrc,vUv+vec2(uPx.x,0.)).a,d=texture2D(uSrc,vUv-vec2(0.,uPx.y)).a,t=texture2D(uSrc,vUv+vec2(0.,uPx.y)).a,c=texture2D(uSrc,vUv).a;
  vec3 n=normalize(vec3((l-r)*uStr,(d-t)*uStr,1.)); float ao=clamp(1.-3.*(((l+r+d+t)*.25)-c),.3,1.); gl_FragColor=vec4(n.xy*.5+.5,ao,1.); }`;
const BARK = NOISE + /* glsl */`
void main(){
  vec2 u=vUv; vec3 c; float h; float fin=pf(u*vec2(24.,48.),vec2(24.,48.)), mid=pf(u*vec2(5.,7.),vec2(5.,7.));
  if(uLayer==0){ vec3 w=cell(u*vec2(15.,24.)+.8*vec2(mid,fin),vec2(15.,24.),1.); float e=smoothstep(.02,.3,w.y-w.x); h=.25+.5*e*(.6+.4*w.z)+.2*fin; vec3 w2=cell(u*vec2(37.,52.)+1.3*vec2(fin,mid),vec2(37.,52.),1.); float e2=smoothstep(.0,.25,w2.y-w2.x); h=clamp(h*.8+.22*e2*e*(.4+w2.z)-.04,0.,1.); c=mix(vec3(.036,.028,.023),vec3(.175,.142,.115),h)*(.72+.35*mid+.3*w2.z); c=mix(c,vec3(.2,.13,.09),smoothstep(.72,.95,w2.z)*e*.4); c=mix(c,vec3(.13,.15,.105),smoothstep(.55,.75,pf(u*vec2(7.,5.)+2.,vec2(7.,5.)))*.5); }
  else if(uLayer==1){ /* tall plates of thin scales, one over the other, with narrow ragged cracks between */
    vec2 q=u*vec2(13.,6.)+vec2(1.1*(pf(u*vec2(9.,13.)+5.,vec2(9.,13.))-.5),1.3*(mid-.5)); vec3 w=cell(q,vec2(13.,6.),1.); float e=smoothstep(-.02,.2,w.y-w.x+.2*(fin-.5)); float s=pf(u*vec2(12.,15.)+floor(w.z*9.)*2.,vec2(12.,15.))*6.+w.z*2., t=fract(s), sc=(floor(s)+smoothstep(0.,.35,t))/8.;
    h=.14+.46*e+.26*sc*e+.1*fin; c=mix(vec3(.105,.08,.064),vec3(.178,.138,.112),fin*.7+.35*w.z); c=mix(c,vec3(.215,.128,.08),smoothstep(.45,.1,t)*.55); c=mix(c,vec3(.205,.18,.158),smoothstep(.6,.95,t)*.4); c=mix(vec3(.05,.037,.03),c,.18+.82*e); c*=.8+.4*mid; }
  else if(uLayer==2){ /* papery sheets in bands, fine lenticels, a few black scars where branches were */
    float s=pf(vec2(u.x*3.,u.y*22.),vec2(3.,22.)), s2=pf(vec2(u.x*7.,u.y*90.),vec2(7.,90.)); c=mix(vec3(.37,.35,.318),vec3(.55,.53,.49),s*.7+.3*s2); c=mix(c,vec3(.5,.36,.27),smoothstep(.5,.78,pf(vec2(u.x*4.,u.y*9.)+3.,vec2(4.,9.)))*.55); c=mix(c,vec3(.3,.295,.285),smoothstep(.52,.75,mid)*.6);
    vec2 l=strokes(vec2(u.x*9.,u.y*52.),vec2(9.,52.),.3,.07,.05,0.), l2=strokes(vec2(u.x*4.,u.y*17.)+2.,vec2(4.,17.),.3,.05,.08,0.); c=mix(c,vec3(.11,.095,.085),l.x*(.25+.6*l.y)); c=mix(c,vec3(.06,.052,.047),l2.x*step(.62,l2.y)*(.5+.5*fin));
    vec2 q=u*vec2(3.,5.)+vec2(.5*(fin-.5),.35*(mid-.5)); vec3 w=cell(q,vec2(3.,5.),.8); float k=smoothstep(.2,.07,w.x*(1.1+.9*fin))*step(.66,w.z); c=mix(c,vec3(.03,.027,.025),k); h=.58+.12*s+.08*s2-.3*k-.12*l.x*l.y-.2*l2.x*step(.62,l2.y); }
  else if(uLayer==3){ float r=pf(vec2(u.x*4.,u.y*36.),vec2(4.,36.)), r2=pf(vec2(u.x*9.,u.y*110.),vec2(9.,110.)), v1=pf(vec2(u.x*46.,u.y*9.),vec2(46.,9.)); vec2 lk=strokes(vec2(u.x*11.,u.y*34.),vec2(11.,34.),.28,.06,.06,0.); vec3 w=cell(u*vec2(2.,3.)+vec2(.25*(mid-.5)),vec2(2.,3.),.8); float ey=step(.55,w.z)*smoothstep(.03,.0,abs(w.x-.13-.03*fin))+step(.55,w.z)*smoothstep(.09,.02,w.x);
    h=.52+.14*r+.12*r2+.12*(v1-.5)+.06*fin-.3*lk.x*lk.y-.28*ey; c=mix(vec3(.128,.128,.118),vec3(.265,.258,.238),clamp(mid*.55+.3*r+.3*(r2-.5)+.25*(v1-.5),0.,1.)); c*=1.-.5*lk.x*lk.y-.45*ey; c=mix(c,vec3(.12,.16,.07),smoothstep(.5,.72,pf(u*vec2(4.,3.)+4.,vec2(4.,3.)))*.65); c=mix(c,vec3(.36,.37,.33),smoothstep(.68,.74,pf(u*vec2(10.,14.)+8.,vec2(10.,14.)))*.5); }
  else if(uLayer==4){ float s=pf(vec2(u.x*22.,u.y*3.),vec2(22.,3.)); vec2 k=strokes(vec2(u.x*12.,u.y*3.),vec2(12.,3.),.6,.05,.25,1.57); h=.4+.3*s-.4*k.x; c=mix(vec3(.13,.12,.11),vec3(.34,.33,.31),s)*(1.-.6*k.x); }
  else { vec3 w=cell(u*vec2(10.,17.)+.4*vec2(mid,fin),vec2(10.,17.),.8); float e=smoothstep(.0,.16,w.y-w.x); h=.15+.6*e+.1*fin; c=mix(vec3(.008),vec3(.045,.043,.043),e*(.4+.8*fin)); c=mix(c,vec3(.13,.125,.12),smoothstep(.66,.8,mid)*.35); }
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(h,0.,1.));
}`;

export interface Tex { ground: THREE.DataArrayTexture; groundN: THREE.DataArrayTexture; tree: THREE.DataArrayTexture; plant: THREE.DataArrayTexture; }
/** Layers of `tree`. */
export const TL = { spruceBark: 0, pineBark: 1, birchBark: 2, beechBark: 3, deadBark: 4, burntBark: 5, spruce: 6, pine: 7, birch: 8, beech: 9, alder: 10, twig: 11 };
/** Layers of `plant`. */
export const PL = { grass: 0, fern: 1, bilberry: 2, reed: 3, fireweed: 4, cotton: 5, heather: 6, flower: 7, dryfern: 8, litter: 9, moss: 10, leafplant: 11 };

export function bake(r: THREE.WebGLRenderer, size: number, n: number, frag: string, normals: number): { a: Uint8Array; b: Uint8Array | null } {
  const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false } as const;
  const A = new THREE.WebGLRenderTarget(size, size, o), B = new THREE.WebGLRenderTarget(size, size, o), U = { uLayer: { value: 0 }, uPx: { value: new THREE.Vector2(1 / size, 1 / size) }, uSrc: { value: A.texture }, uStr: { value: normals } };
  const p = new FS(rawMat(VS_FS, frag, U)), q = new FS(rawMat(VS_FS, NORMAL, U)), L = size * size * 4, a = new Uint8Array(L * n), b = normals ? new Uint8Array(L * n) : null;
  for (let i = 0; i < n; i++) { U.uLayer.value = i; p.render(r, A); r.readRenderTargetPixels(A, 0, 0, size, size, a.subarray(i * L, i * L + L)); if (b) { q.render(r, B); r.readRenderTargetPixels(B, 0, 0, size, size, b.subarray(i * L, i * L + L)); } }
  r.setRenderTarget(null); A.dispose(); B.dispose(); p.material.dispose(); q.material.dispose(); return { a, b };
}
export function arr(data: Uint8Array, s: number, n: number, aniso: number, clampT = false) { const t = new THREE.DataArrayTexture(data as any, s, s, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }

type Ctx = CanvasRenderingContext2D;
const rgb = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
/** Fills transparent texels with the average colour so mip levels do not go dark at the edges. */
function bleed(d: Uint8ClampedArray) { let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } if (!n) return; r /= n; g /= n; b /= n; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] = d[i] * a + r * (1 - a); d[i + 1] = d[i + 1] * a + g * (1 - a); d[i + 2] = d[i + 2] * a + b * (1 - a); } }
function paint(size: number, fns: ((c: Ctx, S: number, r: Rng) => void)[]): Uint8Array {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d', { willReadFrequently: true })!; const L = size * size * 4, out = new Uint8Array(L * fns.length);
  fns.forEach((f, i) => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, size, size); c.lineCap = 'round'; f(c, size, new Rng(100 + i)); const im = c.getImageData(0, 0, size, size); bleed(im.data);
    for (let y = 0; y < size; y++) out.set(im.data.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), i * L + y * size * 4); });
  return out;
}
/** A conifer bough seen from above: stem along +x from the left edge, forked twigs either side, short needles on everything. */
function bough(needle: number, dens: number, col: number[][], spread: number) {
  return (c: Ctx, S: number, r: Rng) => {
    const mid = S / 2; c.lineWidth = S * 0.011; c.strokeStyle = rgb(58, 42, 30); c.beginPath(); c.moveTo(0, mid); c.lineTo(S * 0.93, mid); c.stroke();
    const twig = (x: number, y: number, a: number, L: number, w: number, dep: number) => {
      const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L; c.lineWidth = w; c.strokeStyle = rgb(62, 48, 32); c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
      if (dep > 0) { const n = Math.max(2, Math.round(L / (S * 0.05))); for (let i = 1; i <= n; i++) for (const s of [-1, 1]) { if (r.chance(0.45)) continue; const u = (i - 0.4 + r.range(-0.25, 0.25)) / (n + 0.4); twig(x + (ex - x) * u, y + (ey - y) * u, a + s * r.range(0.5, 0.8), L * (0.42 - 0.22 * u) * r.range(0.7, 1.15), w * 0.7, 0); } }
      const M = Math.floor(L / S * dens * 150); for (let m = 0; m < M; m++) { const u = m / M, px = x + (ex - x) * u, py = y + (ey - y) * u; for (const s of [-1, 1]) { const q = a + s * r.range(0.55, 1.05), l = needle * S * r.range(0.65, 1.2), v = r.next() * (0.55 + 0.45 * u), p = col[0], o = col[1]; c.strokeStyle = rgb(p[0] + (o[0] - p[0]) * v, p[1] + (o[1] - p[1]) * v, p[2] + (o[2] - p[2]) * v); c.lineWidth = S * 0.0046; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(q) * l, py + Math.sin(q) * l); c.stroke(); } }
    };
    const N = 10; for (let k = 0; k < N; k++) for (const sd of [-1, 1]) { const t = (k + r.range(0, 0.9)) / N, x = S * (0.03 + 0.88 * t), L = S * spread * (0.36 + 0.64 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.95))) * (1 - 0.7 * t * t) * r.range(0.62, 1.12); twig(x, mid, sd * r.range(0.62, 1.12) * (1 - 0.3 * t), L, S * 0.005, 1); }
    twig(S * 0.8, mid, 0, S * 0.17, S * 0.005, 1);
  };
}
/** The end of a pine limb: shoots that fork and fork again, each a bottle brush of long needles leaning towards its tip, with air between them. */
function tuft(c: Ctx, S: number, r: Rng) {
  const brush: number[][] = [];
  const shoot = (x: number, y: number, a: number, L: number, w: number, dep: number) => {
    const b = a + r.range(-0.25, 0.25), mx = x + Math.cos(a) * L * 0.5, my = y + Math.sin(a) * L * 0.5, ex = mx + Math.cos(b) * L * 0.5, ey = my + Math.sin(b) * L * 0.5; c.strokeStyle = rgb(84, 60, 42); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
    if (dep > 0) { for (let k = 0, n = 2 + dep; k < n; k++) { const u = k ? r.range(0.35, 0.95) : 1; shoot(x + (ex - x) * u, y + (ey - y) * u, b + (k ? (k % 2 ? 1 : -1) * r.range(0.5, 1.05) : r.range(-0.2, 0.2)), L * r.range(0.52, 0.74), w * 0.62, dep - 1); } } else brush.push([x, y, ex, ey, b]);
  };
  for (let k = 0; k < 7; k++) shoot(S / 2, S / 2, k / 7 * 6.283 + r.range(-0.4, 0.4), S * r.range(0.14, 0.23), S * 0.01, 2);
  // the shaded needles first, the ones in the light on top
  for (const pass of [0, 1]) for (const [x, y, ex, ey, a] of brush) { const sh = r.range(0.82, 1.12); for (let m = 0; m < 24; m++) { const u = r.range(-0.1, 1), s = m % 2 ? 1 : -1, q = a + s * r.range(0.22, 1.05) * (1.1 - 0.55 * u), l = S * r.range(0.034, 0.058) * (1 - 0.25 * u), v = (pass ? 0.45 + 0.55 * r.next() : 0.3 * r.next()) * sh, px = x + (ex - x) * u, py = y + (ey - y) * u; if (Math.hypot(px + Math.cos(q) * l - S / 2, py + Math.sin(q) * l - S / 2) > S * 0.495) continue; c.strokeStyle = rgb(34 + 56 * v, 50 + 60 * v, 38 + 38 * v); c.lineWidth = S * 0.0036; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(q) * l, py + Math.sin(q) * l); c.stroke(); } }
}
/** Spray of broad leaves. Painted pale; season tint is applied in the shader. */
function spray(size: number, count: number, asp: number, serr: number) {
  return (c: Ctx, S: number, r: Rng) => {
    const tips: number[][] = []; const br = (x: number, y: number, a: number, l: number, w: number, d: number) => { const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; c.strokeStyle = rgb(70, 56, 44); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.2) * l * 0.5, y + Math.sin(a + 0.2) * l * 0.5, ex, ey); c.stroke(); tips.push([ex, ey, a], [(x + ex) / 2, (y + ey) / 2, a + 0.5]); if (d > 0) for (let i = 0; i < 3; i++) br(x + (ex - x) * r.range(0.35, 1), y + (ey - y) * r.range(0.35, 1), a + r.range(-0.95, 0.95), l * r.range(0.5, 0.72), w * 0.6, d - 1); };
    for (let i = 0; i < 6; i++) br(S / 2, S / 2, i / 6 * 6.283 + r.range(-0.4, 0.4), S * 0.2, S * 0.01, 2);
    for (let i = 0; i < count; i++) { const t = r.pick(tips), x = t[0] + r.gauss() * S * 0.035, y = t[1] + r.gauss() * S * 0.035; if (Math.hypot(x - S / 2, y - S / 2) > S * 0.47) continue; const a = t[2] + r.range(-1.3, 1.3), l = size * S * r.range(0.75, 1.2), v = r.range(0.55, 1); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = rgb(152 * v, 168 * v, 92 * v); c.beginPath(); c.moveTo(0, 0); const w = l * asp; for (let s = 0; s <= 8; s++) { const u = s / 8; c.lineTo(u * l, -Math.sin(Math.PI * Math.pow(u, 0.8)) * w * (1 + serr * (s % 2 ? 0.18 : -0.1))); } for (let s = 8; s >= 0; s--) { const u = s / 8; c.lineTo(u * l, Math.sin(Math.PI * Math.pow(u, 0.8)) * w * (1 + serr * (s % 2 ? 0.18 : -0.1))); } c.fill(); c.strokeStyle = rgb(190 * v, 200 * v, 130 * v, 0.7); c.lineWidth = Math.max(1, S * 0.002); c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.9, 0); c.stroke(); c.restore(); }
  };
}
function twigs(c: Ctx, S: number, r: Rng) { const br = (x: number, y: number, a: number, l: number, w: number, d: number) => { const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; const v = r.range(0.7, 1); c.strokeStyle = rgb(118 * v, 108 * v, 96 * v); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + ex) / 2 + r.range(-6, 6), (y + ey) / 2 + r.range(-6, 6), ex, ey); c.stroke(); if (d > 0) for (let i = 0; i < 4; i++) br(x + (ex - x) * r.range(0.3, 1), y + (ey - y) * r.range(0.3, 1), a + r.pick([-1, 1]) * r.range(0.35, 0.8), l * r.range(0.4, 0.62), w * 0.62, d - 1); }; br(0, S / 2, 0, S * 0.55, S * 0.016, 3); br(S * 0.3, S / 2, 0.12, S * 0.5, S * 0.01, 3); }
const blades = (n: number, h: number, col: number[][], w: number, lean: number, seed = 0) => (c: Ctx, S: number, r: Rng) => { for (let i = 0; i < seed; i++) r.next(); for (let i = 0; i < n; i++) { const x = S * (0.5 + (r.next() - 0.5) * 0.72), l = S * h * r.range(0.55, 1), k = (x / S - 0.5) * lean * S + r.gauss() * S * 0.07, v = r.next(), a = col[0], b = col[1]; const g = c.createLinearGradient(0, S, 0, S - l); g.addColorStop(0, rgb(a[0] * 0.5, a[1] * 0.5, a[2] * 0.5)); g.addColorStop(0.5, rgb(a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v)); g.addColorStop(1, rgb(b[0], b[1], b[2])); c.fillStyle = g; const W = S * w * r.range(0.7, 1.2); c.beginPath(); c.moveTo(x - W, S); c.quadraticCurveTo(x - W * 0.4 + k * 0.35, S - l * 0.6, x + k, S - l); c.quadraticCurveTo(x + W * 0.6 + k * 0.35, S - l * 0.6, x + W, S); c.fill(); } };
/** Meadow grass: many thin blades, each bowing under its own weight; some are dry, some carry seeds. */
const meadow = (n: number) => (c: Ctx, S: number, r: Rng) => {
  for (let i = 0; i < n; i++) {
    const x = S * (0.5 + (r.next() - 0.5) * 0.78), out = x / S - 0.5, l = S * 0.98 * (1 - Math.pow(r.next(), 1.6) * 0.66) * (1 - 0.5 * Math.abs(out)), k = out * 0.75 * S * (l / S) + r.gauss() * S * 0.085, bow = Math.min(1, Math.abs(k) / (S * 0.16)) * r.range(0.05, 0.5), W = S * r.range(0.0026, 0.0052), ex = x + k, ey = S - l * (1 - 0.5 * bow), qx = x + k * 0.22, qy = S - l * 1.04, v = r.next(), dry = r.chance(0.15);
    const a = dry ? [128, 112, 70] : [62 + 14 * v, 84 + 10 * v, 40 + 8 * v], b = dry ? [186, 168, 116] : [112 + 40 * v, 130 + 20 * v, 70 + 24 * v], g = c.createLinearGradient(0, S, 0, S - l); g.addColorStop(0, rgb(a[0] * 0.5, a[1] * 0.5, a[2] * 0.48)); g.addColorStop(0.45, rgb(a[0], a[1], a[2])); g.addColorStop(1, rgb(b[0], b[1], b[2]));
    c.fillStyle = g; c.beginPath(); c.moveTo(x - W, S); c.quadraticCurveTo(qx - W * 0.8, qy, ex, ey); c.quadraticCurveTo(qx + W * 0.8, qy, x + W, S); c.fill();
    if (l > S * 0.7 && bow < 0.22 && r.chance(0.3)) { c.fillStyle = rgb(122, 112, 74); const ang = Math.atan2(ey - qy, ex - qx); for (let m = 0; m < 16; m++) { const t = m / 16 * S * 0.075; c.save(); c.translate(ex - Math.cos(ang) * t, ey - Math.sin(ang) * t); c.rotate(ang + (m % 2 ? 0.5 : -0.5)); c.beginPath(); c.ellipse(S * 0.003, 0, S * 0.0052, S * 0.0019, 0, 0, 6.3); c.fill(); c.restore(); } }
  }
};
/** Fern frond: stem along +y from the bottom. */
const frond = (col: number[], col2: number[]) => (c: Ctx, S: number, r: Rng) => {
  c.strokeStyle = rgb(col[0] * 0.8, col[1] * 0.62, col[2] * 0.6); c.lineWidth = S * 0.011; c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, S * 0.02); c.stroke(); const N = 17;
  for (let i = 1; i <= N; i++) for (const s of [-1, 1]) { const t = (i + (s > 0 ? 0.3 : 0)) / (N + 1), y = S - t * S * 0.97; if (t < 0.09) continue; const L = S * 0.47 * Math.pow(Math.sin(Math.PI * (0.14 + 0.86 * t)), 0.7) * (1 - 0.25 * t), a = s > 0 ? -0.36 : Math.PI + 0.36, M = 12, v0 = r.next();
    c.strokeStyle = rgb(col[0], col[1], col[2]); c.lineWidth = S * 0.004; c.beginPath(); c.moveTo(S / 2, y); c.lineTo(S / 2 + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
    for (let m = 0; m < M; m++) { const u = (m + 0.4) / M, px = S / 2 + Math.cos(a) * L * u, py = y + Math.sin(a) * L * u, l = S * 0.0205 * (1 - u * 0.78) * (1 - 0.4 * t), v = v0 * 0.6 + 0.4 * r.next(); c.fillStyle = rgb(col[0] + (col2[0] - col[0]) * v, col[1] + (col2[1] - col[1]) * v, col[2] + (col2[2] - col[2]) * v); for (const q of [-1, 1]) { c.beginPath(); c.ellipse(px + s * l * 0.3, py + q * l * 0.5, l * 0.42, l * 0.68, s * 0.55, 0, 6.3); c.fill(); } } } };
const shrub = (leaf: number[], berry: number[] | null, n: number, sz: number) => (c: Ctx, S: number, r: Rng) => { const tips: number[][] = []; for (let i = 0; i < 15; i++) { let x = S / 2 + r.range(-0.08, 0.08) * S, y = S, a = -Math.PI / 2 + r.range(-0.85, 0.85); c.strokeStyle = rgb(84, 58, 40); c.lineWidth = S * 0.007; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) { x += Math.cos(a) * S * 0.115; y += Math.sin(a) * S * 0.115; a += r.range(-0.35, 0.35); c.lineTo(x, y); tips.push([x, y]); } c.stroke(); } for (let i = 0; i < n; i++) { const t = r.pick(tips), x = t[0] + r.gauss() * S * 0.03, y = t[1] + r.gauss() * S * 0.03, v = r.range(0.6, 1.05); c.save(); c.translate(x, y); c.rotate(r.range(0, 6.3)); c.fillStyle = rgb(leaf[0] * v, leaf[1] * v, leaf[2] * v); c.beginPath(); c.ellipse(0, 0, sz * S, sz * S * 0.55, 0, 0, 6.3); c.fill(); c.restore(); } if (berry) for (let i = 0; i < 26; i++) { const t = r.pick(tips); c.fillStyle = rgb(berry[0], berry[1], berry[2]); c.beginPath(); c.arc(t[0] + r.gauss() * S * 0.02, t[1] + r.gauss() * S * 0.02, S * 0.011, 0, 6.3); c.fill(); } };
const spikes = (stem: number[], flower: number[], n: number, leaves: number[]) => (c: Ctx, S: number, r: Rng) => { for (let i = 0; i < n; i++) { const x = S * r.range(0.24, 0.76), top = S * r.range(0.04, 0.32), k = r.range(-0.06, 0.06) * S; c.strokeStyle = rgb(stem[0], stem[1], stem[2]); c.lineWidth = S * 0.007; c.beginPath(); c.moveTo(x, S); c.quadraticCurveTo(x, S * 0.5, x + k, top); c.stroke(); for (let m = 0; m < 26; m++) { const t = r.next(), y = S - (S - top) * t * 0.62, sx = x + k * t * 0.4; c.fillStyle = rgb(leaves[0] * r.range(0.7, 1), leaves[1] * r.range(0.7, 1), leaves[2]); c.save(); c.translate(sx, y); c.rotate(r.pick([-1, 1]) * r.range(0.3, 0.9) + (r.chance(0.5) ? Math.PI : 0)); c.beginPath(); c.ellipse(S * 0.04, 0, S * 0.045, S * 0.008, 0, 0, 6.3); c.fill(); c.restore(); } for (let m = 0; m < 110; m++) { const t = r.next(), y = top + (S * 0.36) * t, sx = x + k * (1 - t * 0.4) + r.gauss() * S * 0.014 * (0.6 + t); c.fillStyle = rgb(flower[0] * r.range(0.75, 1.05), flower[1] * r.range(0.7, 1.1), flower[2] * r.range(0.8, 1.05)); c.save(); c.translate(sx, y); c.rotate(r.range(0, 6.3)); c.beginPath(); c.ellipse(0, 0, S * 0.0085 * r.range(0.6, 1.15), S * 0.0046, 0, 0, 6.3); c.fill(); c.restore(); } } };

export function makeTextures(r: THREE.WebGLRenderer, size: number): Tex {
  const aniso = Math.min(8, r.capabilities.getMaxAnisotropy());
  const g = bake(r, size, 8, GROUND, 5.5), bk = bake(r, size, 6, BARK, 0);
  const cards = paint(size, [
    bough(0.02, 0.8, [[38, 54, 36], [98, 116, 70]], 0.44), tuft, spray(0.045, 640, 0.33, 0.6), spray(0.062, 540, 0.3, 0.2), spray(0.062, 430, 0.4, 0.3), twigs,
  ]);
  const L = size * size * 4, tree = new Uint8Array(L * 12); tree.set(bk.a); for (let i = 0; i < 6; i++) for (let k = i * L + 3; k < (i + 1) * L; k += 4) tree[k] = 255;
  // canvas colours are sRGB; the shader squares its samples, so convert to that encoding
  const enc = (a: Uint8Array) => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) t[i] = Math.round(Math.sqrt(Math.pow(i / 255, 2.2)) * 255); for (let i = 0; i < a.length; i += 4) { a[i] = t[a[i]]; a[i + 1] = t[a[i + 1]]; a[i + 2] = t[a[i + 2]]; } return a; };
  tree.set(enc(cards), 6 * L);
  const plants = enc(paint(size, [
    meadow(118), frond([72, 98, 50], [116, 142, 74]), shrub([66, 96, 46], [38, 42, 78], 430, 0.019),
    blades(30, 1, [[92, 104, 58], [166, 150, 98]], 0.0095, 0.22, 5), spikes([98, 74, 56], [158, 88, 134], 7, [82, 112, 58]),
    (c, S, q) => { blades(34, 0.6, [[88, 96, 50], [150, 128, 74]], 0.005, 0.4)(c, S, q); for (let i = 0; i < 9; i++) { const x = S * q.range(0.2, 0.8), y = S * q.range(0.12, 0.45); c.strokeStyle = rgb(120, 118, 70); c.lineWidth = S * 0.005; c.beginPath(); c.moveTo(x, S); c.lineTo(x, y); c.stroke(); for (let k = 0; k < 60; k++) { c.fillStyle = rgb(226, 224, 214, 0.75); c.beginPath(); c.arc(x + q.gauss() * S * 0.019, y + q.gauss() * S * 0.021, S * 0.008, 0, 6.3); c.fill(); } } },
    spikes([92, 70, 52], [146, 92, 130], 13, [74, 82, 50]),
    (c, S, q) => { shrub([74, 116, 54], null, 190, 0.026)(c, S, q); for (let i = 0; i < 13; i++) { const x = S * q.range(0.15, 0.85), y = S * q.range(0.25, 0.7); for (let k = 0; k < 6; k++) { c.save(); c.translate(x, y); c.rotate(k * 1.047); c.fillStyle = rgb(236, 236, 226); c.beginPath(); c.ellipse(S * 0.02, 0, S * 0.021, S * 0.0105, 0, 0, 6.3); c.fill(); c.restore(); } c.fillStyle = rgb(214, 186, 72); c.beginPath(); c.arc(x, y, S * 0.008, 0, 6.3); c.fill(); } },
    frond([122, 82, 44], [160, 112, 62]), twigs,
    (c, S, q) => { for (let i = 0; i < 900; i++) { const x = S * (0.5 + q.gauss() * 0.17), y = S - Math.abs(q.gauss()) * S * 0.2, v = q.next(); c.strokeStyle = rgb(74 + 60 * v, 98 + 56 * v, 34 + 18 * v); c.lineWidth = S * 0.006; c.beginPath(); c.moveTo(x, y); c.lineTo(x + q.gauss() * S * 0.02, y - S * 0.045); c.stroke(); } },
    (c, S, q) => { for (let i = 0; i < 34; i++) { const a = -Math.PI / 2 + q.range(-1.2, 1.2), l = S * q.range(0.16, 0.34), v = q.range(0.6, 1), h = q.range(0, 0.42) * S, dx = q.range(-0.28, 0.28) * S; c.strokeStyle = rgb(84, 74, 48); c.lineWidth = S * 0.004; c.beginPath(); c.moveTo(S / 2 + dx * 0.4, S); c.lineTo(S / 2 + dx, S * 0.99 - h); c.stroke(); c.save(); c.translate(S / 2 + dx, S * 0.99 - h); c.rotate(a); c.fillStyle = rgb(78 * v, 104 * v, 52 * v); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, -l * 0.24, l, 0); c.quadraticCurveTo(l * 0.45, l * 0.24, 0, 0); c.fill(); c.strokeStyle = rgb(120, 156, 84, 0.8); c.lineWidth = S * 0.004; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.95, 0); c.stroke(); c.restore(); } },
  ]));
  return { ground: arr(g.a, size, 8, aniso), groundN: arr(g.b!, size, 8, aniso), tree: arr(tree, size, 12, aniso), plant: arr(plants, size, 12, 4, true) };
}
