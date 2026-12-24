import * as THREE from 'three';
import type { Cave } from '../world/caves';
import { M, Part, Struct } from '../world/structures';
import { G, mat } from './glsl';
import { Geo } from './geo';
import { NOISE, Tex, arr, bake } from './textures';
import { TRI, icosphere, rockGeo } from './vegetation';

/** Surfaces of built things, one layer per material; u runs across the grain, v along it. */
const PROP = NOISE + /* glsl */`
void main(){ vec2 u=vUv; vec3 c=vec3(.2); float h=.5; float fin=pf(u*vec2(40.),vec2(40.)), mid=pf(u*vec2(6.),vec2(6.)); float gr=pf(vec2(u.x*46.,u.y*4.),vec2(46.,4.)), gr2=pf(vec2(u.x*14.,u.y*2.),vec2(14.,2.));
  if(uLayer==0){ vec2 k=strokes(vec2(u.x*10.,u.y*3.),vec2(10.,3.),.7,.045,.2,1.57); c=mix(vec3(.085,.07,.055),vec3(.21,.185,.155),gr*.6+gr2*.5); c*=1.-.65*k.x*step(.4,k.y); vec3 w=cell(u*vec2(4.,3.),vec2(4.,3.),1.); float kn=smoothstep(.13,.05,w.x)*step(.55,w.z); c=mix(c,vec3(.05,.035,.025),kn*.8); c=mix(c,vec3(.13,.145,.1),smoothstep(.6,.8,mid)*.4); h=.45+.3*gr-.35*k.x-.1*kn; }
  else if(uLayer==1||uLayer==2||uLayer>13){ bool wea=uLayer==1||uLayer==15; float n=uLayer==14?8.:6.; float x=u.x*n, id=h1(vec2(floor(x),3.)), f=fract(x), ed=smoothstep(.0,.035,f)*smoothstep(1.,.965,f); float g=pf(vec2(u.x*60.+id*9.,u.y*3.+id*5.),vec2(60.,3.)); float cut=uLayer>13?0.:step(.985,fract(u.y*1.+id*3.7)); vec3 a=wea?vec3(.115,.1,.083):uLayer==14?vec3(.15,.104,.064):vec3(.15,.095,.052), b=wea?vec3(.235,.215,.185):uLayer==14?vec3(.275,.2,.13):vec3(.3,.205,.12); c=mix(a,b,g*.75+.3*id)*(.78+.4*id)*(uLayer==14?.92+.16*gr2:1.); vec3 w=cell(vec2(x,u.y*3.+id*4.),vec2(n,3.),1.); c*=1.-.45*smoothstep(.1,.03,w.x)*step(.7,w.z); c*=mix(.22,1.,ed); c*=1.-.6*cut; if(wea) c=mix(c,vec3(.12,.14,.09),smoothstep(.62,.8,mid)*.35); h=(.35+.35*g)*mix(.2,1.,ed); }
  else if(uLayer==3){ float a=pf(u*7.,vec2(7.)),s=pf(u*34.,vec2(34.)); c=mix(vec3(.085,.083,.078),vec3(.225,.215,.198),a*.7+s*.35); c=mix(c,vec3(.19,.2,.14),smoothstep(.58,.74,pf(u*9.+3.,vec2(9.)))*.5); h=.3+.4*a+.3*s; }
  else if(uLayer==4){ float r=u.y*5.; float row=floor(r), fy=fract(r), x=u.x*7.+h1(vec2(row,1.))*3.; float id=h1(vec2(floor(x),row)), fx=fract(x); float ed=smoothstep(.0,.05,fx)*smoothstep(1.,.95,fx), lap=smoothstep(1.,.9,fy); float g=pf(vec2(u.x*70.,u.y*5.),vec2(70.,5.)); c=mix(vec3(.07,.062,.052),vec3(.185,.17,.145),g*.6+.4*id)*mix(.3,1.,ed)*mix(.35,1.,lap); c=mix(c,vec3(.075,.1,.03),smoothstep(.55,.75,pf(u*5.+2.,vec2(5.)))*.75); h=(.3+.4*fy+.2*g)*mix(.4,1.,ed); }
  else if(uLayer==5){ float a=pf(u*8.,vec2(8.)),s=pf(u*30.,vec2(30.)); c=mix(vec3(.1,.042,.02),vec3(.24,.1,.04),a*.7+s*.4); c=mix(c,vec3(.16,.15,.14),smoothstep(.6,.75,pf(u*5.+7.,vec2(5.)))*.5); c*=.75+.35*smoothstep(.2,.8,pf(vec2(u.x*20.,u.y*2.),vec2(20.,2.))); h=.4+.3*s; }
  else if(uLayer==6||uLayer==11){ float n=uLayer==6?64.:34.; vec2 q=u*n; float a=abs(sin(q.x*3.1416)),b=abs(sin(q.y*3.1416)); float w=mix(a,b,step(.5,fract((floor(q.x)+floor(q.y))*.5))); c=vec3(.62)*(.62+.38*w)*(.8+.35*mid); if(uLayer==11) c*=.75+.5*fin; h=.3+.5*w; }
  else if(uLayer==7){ c=vec3(.34)*(.75+.35*mid)*(.85+.3*fin); c=mix(c,vec3(.26,.14,.08),smoothstep(.66,.82,pf(u*11.,vec2(11.)))*.6); h=.5+.15*fin; }
  else if(uLayer==8){ vec2 q=u-.5; float r=length(q)*2.; float ring=.5+.5*sin((r*13.+1.2*pf(u*4.,vec2(4.)))*6.283); float cr=smoothstep(.03,.0,abs(fract(atan(q.y,q.x)/6.283*3.+.1)-.5)*r)*step(.12,r); c=mix(vec3(.3,.215,.13),vec3(.44,.335,.215),ring*.6+.4*gr); c*=1.-.5*cr; c=mix(c,vec3(.1,.075,.055),smoothstep(.86,.97,r)); h=.5+.2*ring-.3*cr; }
  else if(uLayer==9){ c=vec3(.66,.63,.55)*(.86+.2*mid+.06*fin); c=mix(c,vec3(.45,.36,.22),smoothstep(.62,.85,pf(u*3.+4.,vec2(3.)))*.35); h=.5; }
  else if(uLayer==10){ vec3 w=cell(u*7.+.4*vec2(mid,fin),vec2(7.),1.); float b=1.-smoothstep(0.,.95,w.x); c=mix(vec3(.026,.034,.013),vec3(.095,.115,.036),.3*b+.4*mid+.4*fin); c=mix(c,vec3(.13,.128,.118),smoothstep(.6,.75,pf(u*5.+8.,vec2(5.)))*.8); h=.3+.3*b+.4*fin; }
  else if(uLayer==12){ c=vec3(.72); h=.5; }
  else { float a=pf(u*9.,vec2(9.)); vec3 w=cell(u*22.,vec2(22.),1.); c=mix(vec3(.032,.024,.017),vec3(.095,.07,.046),a*.6+.4*fin)*(.7+.5*smoothstep(.0,.6,w.x)); h=.3+.4*a+.2*fin; }
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(h,0.,1.)); }`;
export const PRU = { uPr: { value: null as any }, uWin: G.uWin, /** cabin lamp, stove mouth, valves, hut lamp */ uEm: { value: new THREE.Vector4(0, 0, 0, 0) } };
export const PVS = /* glsl */`attribute vec4 aT; attribute vec3 aC; varying vec3 vP, vN, vC; varying vec2 vU; varying vec4 vT; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vU=uv; vT=aT; vC=aC; gl_Position=projectionMatrix*viewMatrix*w; }`;
const PFS = /* glsl */`uniform sampler2DArray uPr; uniform vec4 uEm; varying vec3 vP, vN, vC; varying vec2 vU; varying vec4 vT;
void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec4 t=texture(uPr,vec3(vU,floor(vT.x+.5))); vec3 c=t.rgb*t.rgb*vC; float h=t.a; vec3 dx=dFdx(vP),dy=dFdy(vP); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(hx*r1+hy*r2); vec3 Nb=normalize(abs(det)*N-g*.018); if(dot(Nb,N)>.2) N=Nb;
  float ind=vT.y; float ao=vT.z*mix(mix(.5,1.,smoothstep(-.05,.6,vP.y-hgt(vP.xz))),1.,ind); float rough=vT.x>6.5&&vT.x<7.5?.62:.93; float wet=uEnv.y*(1.-ind); c*=1.-.38*wet; rough=mix(rough,.6,wet); float sn=(1.-ind)*uEnv.x*smoothstep(.45,.8,N.y+.25*(vn(vP.xz*5.)-.5)); c=mix(c,vec3(.74,.79,.86),sn);
  float can=canopy(vP.xz)*(1.-ind); ao*=mix(1.,.6,can); float sh=keyShadow(vP,normalize(vN)*(gl_FrontFacing?1.:-1.),1.3); vec3 o=shade(c,N,vP,rough,0.,ao*mix(1.,.0,ind),sh); if(ind>.01) o+=c*winLight(vP,N)*ind*vT.z;
  float e=vT.w; if(e>1.5){ float f=e<2.5?uEm.y:e<3.5?uEm.z:e<4.5?uEm.w:smoothstep(.25,1.,uEm.x); vec3 ec=e<2.5?vec3(1.,.36,.08):e<3.5?vec3(1.,.38,.1):vec3(1.,.6,.25); o=mix(o,ec*f*(e<2.5?.6+.8*vn(vU*9.+uTime*3.):1.),min(f,1.)); }
  gl_FragColor=vec4(o,1.); }`;
const GFS = /* glsl */`uniform vec4 uEm; varying vec3 vP, vN, vC; varying vec2 vU; varying vec4 vT; void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); float d=dot(N,V); if(d<0.){ N=-N; d=-d; } float fr=.04+.96*pow(max(1.-d,0.),5.); vec3 r=skyGrad(reflect(-V,N))*(.25+.75*texture(uTSh,wuv(vP.xz)).r*.0+.4); float k=smoothstep(8.,50.,distance(vP,uCam)); vec3 glow=vec3(1.,.55,.2)*uEm.x*(.35+.65*k); float a=clamp(fr*.9+.06+uEm.x*k*.9,0.,1.); gl_FragColor=vec4((r*fr+glow*k*.9+vec3(.02)*uAmbUp)/max(a,.05),a); }`;

const rocks: Record<number, THREE.BufferGeometry> = {};
function lowRock(d: number, seed: number) { const k = d * 10 + seed % 5; if (rocks[k]) return rocks[k]; if (d >= 4) return (rocks[k] = rockGeo(seed % 5 + 40, 6)); const { p, ix } = icosphere(d), f = new Float32Array(p.length * 3); p.forEach(([x, y, z], i) => { const s = 1 + 0.16 * Math.sin(x * 4.3 + seed) + 0.14 * Math.sin(y * 5.1 + seed * 2) + 0.12 * Math.sin(z * 4.7 + seed * 3); f.set([x * s, y * s, z * s], i * 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setIndex(ix); g.computeVertexNormals(); return (rocks[k] = g); }

/** Turns parts into one geometry. With a Struct the result is in world space, without one it stays local. */
export function partsGeo(parts: Part[], s?: { x: number; y: number; z: number; yaw: number }): THREE.BufferGeometry {
  const g = new Geo(), col: number[] = [], M4 = new THREE.Matrix4(), base = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); if (s) base.makeRotationY(s.yaw).setPosition(s.x, s.y, s.z);
  for (const p of parts) {
    const n0 = g.count; e.set(p.r[0], p.r[1], p.r[2], 'YXZ'); q.setFromEuler(e); M4.compose(new THREE.Vector3(p.p[0], p.p[1], p.p[2]), q, new THREE.Vector3(1, 1, 1)).premultiply(base);
    if (p.s === 'box') g.box(0, 0, 0, p.d[0], p.d[1], p.d[2], p.m, M4, 1, p.m === M.Shingle || p.m === M.Rust ? 0.5 : 1, 0, p.m !== M.Shingle && p.m !== M.Rust);
    else if (p.s === 'card') { const o = new Geo(), a = p.d[0] / 2, b = p.d[1] / 2; o.quad(o.v(-a, -b, 0, 0, 0, 1, 0, 0, p.m), o.v(a, -b, 0, 0, 0, 1, 1, 0, p.m), o.v(a, b, 0, 0, 0, 1, 1, 1, p.m), o.v(-a, b, 0, 0, 0, 1, 0, 1, p.m)); g.add(o, M4); }
    else if (p.s === 'cyl') { const o = new Geo(), [r0, r1, h] = p.d, seg = Math.max(r0, r1) > 0.22 ? 18 : Math.max(r0, r1) > 0.1 ? 14 : Math.max(r0, r1) > 0.05 ? 9 : 6; o.tube([[0, -h / 2, 0], [0, h / 2, 0]], [r0, r1], seg, p.m, Math.max(1, Math.round(6.283 * Math.max(r0, r1) / 1.0)), 1, null, 1, false); for (const t of [-1, 1]) { const r = t < 0 ? r0 : r1; if (r < 0.012) continue; const L = p.m === M.Log || p.m === M.LogEnd ? M.LogEnd : p.m, c = o.v(0, t * h / 2, 0, 0, t, 0, 0.5, 0.5, L), ring: number[] = []; for (let k = 0; k <= seg; k++) { const a = k / seg * 6.2832; ring.push(o.v(Math.cos(a) * r, t * h / 2, Math.sin(a) * r, 0, t, 0, 0.5 + 0.49 * Math.cos(a), 0.5 + 0.49 * Math.sin(a), L)); } for (let k = 0; k < seg; k++) t > 0 ? o.i.push(c, ring[k + 1], ring[k]) : o.i.push(c, ring[k], ring[k + 1]); } g.add(o, M4); }
    else { const big = Math.max(...p.d), src = lowRock(big > 1.2 ? 4 : 2, p.seed), P = src.attributes.position, N = src.attributes.normal, o = new Geo(), sc = new THREE.Matrix4().makeScale(p.d[0], p.d[1], p.d[2]); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)); const uv = ay > ax && ay > az ? [x * p.d[0], z * p.d[2]] : ax > az ? [z * p.d[2], y * p.d[1]] : [x * p.d[0], y * p.d[1]]; o.v(x, y, z, N.getX(i), N.getY(i), N.getZ(i), uv[0] * 0.6 + p.seed * 0.37, uv[1] * 0.6, p.m); } if (src.index) for (let i = 0; i < src.index.count; i++) o.i.push(src.index.getX(i)); else for (let i = 0; i < P.count; i++) o.i.push(i); g.add(o, M4.clone().multiply(sc)); }
    const v = 0.9 + 0.2 * ((p.seed * 0.618) % 1), k0 = p.s === 'card' || p.m === M.Glass ? 1 : v; for (let k = n0; k < g.count; k++) { col.push(p.c[0] * k0, p.c[1] * k0, p.c[2] * k0); g.t[k * 4 + 1] = p.ind; g.t[k * 4 + 3] = p.e; }
  }
  const b = g.build(); b.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3)); b.computeBoundingSphere(); b.computeBoundingBox(); return b;
}

export class Props {
  mat: THREE.ShaderMaterial; glass: THREE.ShaderMaterial; shMat: THREE.ShaderMaterial; group = new THREE.Group(); shadow = new THREE.Group(); by = new Map<string, THREE.Mesh[]>(); caveMat: THREE.ShaderMaterial;
  constructor(r: THREE.WebGLRenderer, public tex: Tex, structs: Struct[], caves: Cave[]) {
    const b = bake(r, 512, 16, PROP, 0); PRU.uPr.value = arr(b.a, 512, 16, Math.min(8, r.capabilities.getMaxAnisotropy()));
    this.mat = mat(PVS, PFS, PRU, { side: THREE.DoubleSide }); this.glass = mat(PVS, GFS, PRU, { side: THREE.DoubleSide, transparent: true, depthWrite: false }); this.shMat = mat('void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', 'void main(){ gl_FragColor=vec4(1.); }', {}, { side: THREE.DoubleSide });
    for (const s of structs) { const tags = new Map<string, Part[]>(); for (const p of s.parts) { let l = tags.get(p.tag); if (!l) tags.set(p.tag, l = []); l.push(p); } for (const [t, l] of tags) this.add(s, t, l); }
    this.caveMat = mat('attribute float aAO; varying vec3 vP, vN; varying float vA; void main(){ vP=position; vN=normal; vA=aAO; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', TRI + 'varying vec3 vP, vN; varying float vA; void main(){ vec3 N; vec4 t=tri(vP,normalize(vN),5.,.38,N); vec3 c=t.rgb*(.7+.5*vn3(vP*.9)); vec3 Nm; vec4 f=tri(vP,normalize(vN),3.,.5,Nm); c=mix(c,f.rgb*1.3,smoothstep(.55,.85,normalize(vN).y)); float w=smoothstep(.45,.75,vn3(vP*vec3(.7,.35,.7))); c*=1.-.35*w; float fr=.03+.5*pow(clamp(1.-dot(N,normalize(uCam-vP)),0.,1.),4.); vec3 o=shade(c,N,vP,mix(.95,.5,w),0.,vA,keyShadow(vP,normalize(vN),1.4)*smoothstep(.08,.5,vA)); gl_FragColor=vec4(o,1.); }', { uGnd: { value: tex.ground }, uGndN: { value: tex.groundN } }, { side: THREE.DoubleSide });
    for (const c of caves) { const m = c.mesh(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.n, 3)); g.setAttribute('aAO', new THREE.BufferAttribute(m.ao, 1)); g.setIndex(new THREE.BufferAttribute(m.ix, 1)); g.computeBoundingSphere(); this.group.add(new THREE.Mesh(g, this.caveMat)); this.shadow.add(new THREE.Mesh(g, this.shMat)); }
  }
  private add(s: Struct, tag: string, parts: Part[]) {
    const h = s.hinges[tag], g = partsGeo(parts, h ? { x: 0, y: 0, z: 0, yaw: 0 } : s), key = s.id + '.' + tag, isGlass = tag === 'glass', m = new THREE.Mesh(g, isGlass ? this.glass : this.mat), out = [m]; m.name = key; if (isGlass) m.renderOrder = 950;
    const mount = (o: THREE.Mesh) => { if (h) { const w = s.w(0, 0, 0); void w; const lx = (h[0] - s.x) * s.c - (h[2] - s.z) * s.s, lz = (h[0] - s.x) * s.s + (h[2] - s.z) * s.c, pivot = new THREE.Matrix4().makeTranslation(-lx, 0, -lz); o.geometry = g; o.userData.h = h; o.userData.pivot = pivot; o.userData.yaw = s.yaw; o.userData.y = s.y; o.matrixAutoUpdate = false; this.swing(o, 0); } };
    mount(m); this.group.add(m); if (!isGlass) { const q = new THREE.Mesh(g, this.shMat); mount(q); this.shadow.add(q); out.push(q); } this.by.set(key, out);
  }
  private swing(o: THREE.Mesh, a: number) { const h = o.userData.h; o.matrix.makeRotationY(o.userData.yaw + a).setPosition(h[0], o.userData.y, h[2]).multiply(o.userData.pivot); o.matrixWorldNeedsUpdate = true; }
  show(key: string, on: boolean) { const l = this.by.get(key); if (l) for (const m of l) m.visible = on; }
  /** Opens a hinged part by angle a. */
  turn(key: string, a: number) { const l = this.by.get(key); if (l) for (const m of l) if (m.userData.h) this.swing(m, a); }
}
export { G };
