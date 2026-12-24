import * as THREE from 'three';
import { mat, G } from './glsl';
import { CLOUDFN, SKYU } from './sky';
import type { Terrain, RiverSample } from '../world/terrain';
import { BOG } from '../world/layout';

export const WU = { uRefl: { value: null as any }, uReflM: { value: new THREE.Matrix4() }, uReflZ: { value: null as any }, uReflInv: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uRain: { value: 0 }, uIceTex: { value: 0 } };
const BODY = CLOUDFN + /* glsl */`
uniform sampler2D uRefl; uniform highp sampler2D uReflZ; uniform mat4 uReflM, uReflInv; uniform float uReflOn, uRain, uLakeIce;
/* noise with its own slope: value, d/dx, d/dy */
vec3 vnd(vec2 p){ vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f),du=6.*f*(1.-f); float a=h21(i),b=h21(i+vec2(1.,0.)),c=h21(i+vec2(0.,1.)),k=h21(i+1.); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+k)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+k)*u.yx)); }
/* five fixed directions, each as strong as it lies along the wind: a wind that turns must not drag the whole lake round with it */
vec2 wav(vec2 p, float t, float a){ vec2 g=vec2(0.); float f=.55, am=a*1.35; for(int i=0;i<5;i++){ float an=float(i)*1.93+.4; vec2 d=vec2(cos(an),sin(an)); float al=dot(d,uWind.xy); d*=al<0.?-1.:1.; float ph=dot(p,d)*f-t*sqrt(f)*1.35+vn(p*f*.35+float(i)*7.)*3.4; g+=d*cos(ph)*am*f*(.14+.86*al*al); f*=1.83; am*=.55; } return g; }
/* The sun or the moon in the water: as small as the one in the sky. Still water shows one, and every fine ripple the wind makes shows its own where its
   slope is just right, so that it breaks into glints by itself; far off the larger waves break the light into a path. */
float keyIn(vec3 P, vec3 N, vec3 V, float open){ float d=distance(P,uCam), far=smoothstep(12.,55.,d), s=0.; if(far>0.) s=far*6.*pow(max(dot(N,normalize(V+uKeyDir)),0.),420.); if(far>=1.) return s;
  float w=uWind.z, sd=dot(reflect(-V,N),uKeyDir), still=exp(-w*.4), n=0.; if(sd>.7){ float a=min(.012+.042*w,.3); vec2 p=P.xz, g=vnd(p*3.7+vec2(uTime*.55,-uTime*.4)).yz*.5; g+=vnd(p*9.-vec2(uTime*.9,uTime*1.2)).yz*.75*smoothstep(16.,5.,d); g+=vnd(p*19.+vec2(uTime*1.7,-uTime*1.3)).yz*.6*smoothstep(7.,2.5,d);
    n=7.*smoothstep(1.-mix(.0021,.0003,still),1.-mix(.0008,.0001,still),dot(reflect(-V,normalize(N+vec3(g.x,0.,g.y)*a)),uKeyDir)); }
  return s+(n+pow(max(sd,0.),mix(45.,500.,still))*mix(.03,.12,still))*open*(1.-far); }
vec3 water(vec3 P, vec3 N, float depth, vec3 V, float foam, vec3 tint, float refl){
  float fr=.02+.98*pow(clamp(1.-dot(N,V),0.,1.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; vec3 sky=skyGrad(R); vec4 cl=clouds(normalize(R)); sky=mix(sky,cl.rgb+flare(normalize(R)),cl.a*.85);
  if(refl>.5&&uReflOn>.5){ vec4 q=uReflM*vec4(P,1.); vec2 u=q.xy/q.w+N.xz*.05; u=clamp(u,.002,.998); vec4 r=texture(uRefl,u); if(r.a>.01){ float z=texture(uReflZ,u).r; vec4 w=uReflInv*vec4(vec3(u,z)*2.-1.,1.); w/=w.w; float D=distance(w.xyz,P); float T=exp(-D*uFog.x*(.32+1.1*exp(-max(w.y*.5-uFog.z,0.)/(uFog.y*1.6)))); r.rgb=mix(mix(uFogCol,sky,.55),r.rgb,T); sky=mix(sky,r.rgb,r.a); } } else { float can=canopy(P.xz+R.xz*9.); sky*=mix(1.,.3,can*(1.-smoothstep(.2,.8,R.y))); }
  float sh=keyShadow(P,vec3(0.,1.,0.),1.); float k=exp(-depth*.95); vec3 bed=texture(uSplat,wuv(P.xz)).b>.5?vec3(.05,.035,.02):vec3(.11,.1,.075); float cau=.75+.5*vn(P.xz*3.+uTime*.6)*k; vec3 am=vec3(.75,.85,1.)*uEnv2.z*.5+uAmbUp*.9+uKeyCol*sh*max(uKeyDir.y,0.)*.8+localLights(P,vec3(0.,1.,0.),.4); vec3 deep=tint*am; vec3 under=mix(deep,bed*am*cau,k*.85);
  vec3 c=mix(under,sky,clamp(fr,0.,1.)); c+=uKeyCol*sh*keyIn(P,N,V,1.-cl.a); c+=localLights(P+vec3(0.,.1,0.),normalize(V+vec3(0.,.6,0.)),.0)*.06; c=mix(c,vec3(.75,.8,.82)*(am*.9),foam); return c; }
vec2 ripples(vec2 p){ if(uRain<.02) return vec2(0.); vec2 g=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(2.6+float(k)*1.3)+float(k)*5.; vec2 i=floor(q),f=q-i; float t=uTime*1.7+h21(i)*7.; float c=fract(t); vec2 o=h22(i+floor(t))*.7+.15; vec2 d=f-o; float l=length(d); float on=step(h21(i+floor(t)*3.1),uRain); g+=on*d/max(l,.02)*sin((l-c*.45)*42.)*smoothstep(.1,.0,abs(l-c*.45))*(1.-c)*.42; } return g; }
`;
const LAKE_FS = BODY + /* glsl */`varying vec3 vP; uniform float uBog;
void main(){ float d=distance(vP,uCam); float hb=hgt(vP.xz); float dep=vP.y-hb; if(dep<.0) discard; vec3 V=normalize(uCam-vP); float ff=smoothstep(260.,20.,d);
  float amp=uBog>.5?.006:clamp(.012+uWind.z*.0052*gust(vP.xz),.008,.085); vec2 g=wav(vP.xz,uTime,amp*mix(.35,1.,ff)*smoothstep(0.,1.6,dep))+ripples(vP.xz)*ff; if(uBog<.5){ float k=min(uWind.z,14.)*.0042*smoothstep(0.,1.,dep); vec2 q=vP.xz*.9-uDrift.xy*3.4; g+=(vnd(q).yz*.9+vnd(q*2.7+5.).yz*.8*ff)*k*(.5+gust(vP.xz)); } vec3 N=normalize(vec3(-g.x,1.,-g.y)); 
  float ice=uLakeIce; vec3 c;
  if(ice>.01){ float edge=smoothstep(.0,.55,ice*1.5-.35*vn(vP.xz*.07)-.12*vn(vP.xz*.6)-smoothstep(1.,6.,dep)*(1.-ice)*.7);
    if(edge>.5){ float cr=1e9; vec2 q=vP.xz*.11; q+=.35*vec2(vn(q*2.),vn(q*2.+7.)); vec2 i=floor(q),f=q-i; float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec2 h=h22(i+o); float l=length(o+h-f); if(l<a){ b=a; a=l; } else if(l<b) b=l; } cr=smoothstep(.028,.0,b-a); float bub=smoothstep(.72,.8,vn(vP.xz*2.7))*.25; vec3 ic=mix(vec3(.05,.09,.11),vec3(.16,.22,.25),vn(vP.xz*.35)*.6+bub); ic=mix(ic,vec3(.5,.56,.6),cr*.7); float sn=smoothstep(.42,.62,uEnv.x*.95+.55*(vn(vP.xz*vec2(.12,.3))-.5)+.2*(vn(vP.xz*1.1)-.5)); float sh=keyShadow(vP,vec3(0.,1.,0.),1.); vec3 Ni=normalize(vec3((vn(vP.xz*1.7)-.5)*.05,1.,(vn(vP.xz*1.7+9.)-.5)*.05)); vec3 a1=shade(ic,Ni,vP,.12,0.,1.,sh); float fr=.04+.96*pow(clamp(1.-dot(Ni,V),0.,1.),5.); a1+=(skyGrad(reflect(-V,Ni))+flare(reflect(-V,Ni)))*fr*.7; vec3 a2=shade(vec3(.74,.79,.87),Ni,vP,.85,0.,1.,sh); c=mix(a1,a2,sn); gl_FragColor=vec4(c,1.); return; } }
  /* what small waves leave at the edge: a thin line that comes and goes, broken into lace; measured in metres from the edge, so that a flat bank gets no wider one than a steep one */
  float fo=0.; if(dep<.5&&uBog<.5&&uWind.z>1.5&&d<160.){ vec2 s2=vec2(hgt(vP.xz+vec2(.7,0.))-hgt(vP.xz-vec2(.7,0.)),hgt(vP.xz+vec2(0.,.7))-hgt(vP.xz-vec2(0.,.7)))/1.4; float e=dep/max(length(s2),.03), near=smoothstep(42.,9.,d);
    float lap=.2+.16*sin(uTime*.85+vn(vP.xz*.33)*11.)+.3*(vn(vP.xz*1.1)-.5); float n=mix(.52,vn(vP.xz*6.3+vec2(uTime*.13,0.))*.55+vn(vP.xz*15.-vec2(0.,uTime*.11))*.45-.3*(vn(vP.xz*41.)-.42)*smoothstep(13.,4.,d),near);
    fo=smoothstep(.2,.03,abs(e-lap))*smoothstep(.34,.66,n)+.4*smoothstep(.9,.1,e)*smoothstep(.56,.78,n)*smoothstep(4.5,10.,uWind.z); fo=min(fo,1.)*mix(.14,.42,near)*smoothstep(160.,70.,d)*smoothstep(1.5,9.,uWind.z); } c=water(vP,N,dep*(uBog>.5?2.8:1.),V,fo,uBog>.5?vec3(.012,.008,.004):vec3(.010,.021,.022),1.-uBog); gl_FragColor=vec4(c,1.); }`;
const RIV_VS = 'attribute vec4 aF; varying vec3 vP; varying vec2 vU; varying vec4 vF; uniform float uLift; void main(){ vec3 p=position; p.y+=uLift*aF.w; vP=p; vU=uv; vF=aF; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }';
const RIV_FS = BODY + /* glsl */`varying vec3 vP; varying vec2 vU; varying vec4 vF; uniform float uFlow, uPh;
/* slope across and along, foam, fine grain, for water that has moved t */
vec4 run(vec2 u, float t, float ff){ vec3 a=vnd(vec2(u.x*1.05,u.y*.8-t*.5)), b=vnd(vec2(u.x*2.9+3.,u.y*2.5-t*1.35)), c=vnd(vec2(u.x*7.3+9.,u.y*6.1-t*2.9)); float br=vn(vec2(u.x*1.7+9.,u.y*.5-t*.25)); vec2 g=a.yz*vec2(1.05,.8)*.075+b.yz*vec2(2.9,2.5)*.026*mix(.35,1.,ff)+c.yz*vec2(7.3,6.1)*.0075*ff; return vec4(g,b.x*.4+c.x*.32+br*.42-.57,c.x-.5); }
void main(){ float hb=hgt(vP.xz); float dep=vP.y-hb; if(dep<.01) discard; float d=distance(vP,uCam); vec3 V=normalize(uCam-vP); float sl=vF.z; float sp=(.55+sl*9.)*4.; float ff=smoothstep(130.,8.,d);
  /* two copies half a turn apart, each carried for four seconds and then put back while the other covers for it */
  float T=uPh*.25,f1=fract(T),f2=fract(T+.5),w2=abs(f1*2.-1.); vec4 r=mix(run(vU+vec2(0.,mod(floor(T),900.)*7.31),(f1-.5)*sp,ff),run(vU+vec2(5.,mod(floor(T+.5),900.)*7.31+3.7),(f2-.5)*sp,ff),w2)/sqrt(w2*w2+(1.-w2)*(1.-w2)); float c0=r.w+.5;
  float am=.8+min(sl,.25)*7.+.5*uRain+.02*uWind.z; vec2 g=r.xy*am; vec2 fl=vF.xy; vec2 w=vec2(-fl.y,fl.x)*g.x+fl*g.y; w+=ripples(vP.xz)*ff; float fa=mix(.45,1.,ff); vec3 N=normalize(vec3(-w.x*fa,1.,-w.y*fa));
  float rough=smoothstep(.05,.3,sl)*smoothstep(.1,.6,uFlow); float fo=smoothstep(.7-.2*rough,.9-.1*rough,r.z+.57)*rough*.7+smoothstep(.16,.02,dep)*.3*smoothstep(.5,.75,c0)*(.25+rough); if(uLakeIce>.35){ float e=smoothstep(.3,.9,uLakeIce)*(1.-rough*1.4); float eg=smoothstep(e*.75,e*.75-.08,dep); if(eg>.5){ gl_FragColor=vec4(shade(mix(vec3(.2,.27,.3),vec3(.74,.79,.87),smoothstep(.3,.6,uEnv.x+.4*(vn(vP.xz*2.)-.5))),vec3(0.,1.,0.),vP,.4,0.,1.,keyShadow(vP,vec3(0.,1.,0.),1.)),1.); return; } }
  float tb=smoothstep(1.15,2.1,uFlow); gl_FragColor=vec4(water(vP,N,dep*(1.05+3.*tb),V,clamp(fo,0.,.92),mix(vec3(.014,.027,.023),vec3(.062,.043,.024),tb),0.),1.); }`;

export function ribbon(rv: RiverSample[], y: (s: RiverSample, i: number) => number, wide: number, across: number, lift: (s: RiverSample, i: number) => number = () => 1): THREE.BufferGeometry {
  const p: number[] = [], u: number[] = [], f: number[] = [], ix: number[] = []; const M = across; rv.forEach((s, i) => { for (let k = 0; k <= M; k++) { const o = (k / M * 2 - 1) * (s.w + wide); p.push(s.x - s.dz * o, y(s, i), s.z + s.dx * o); u.push(o, i * 2); f.push(s.dx, s.dz, s.slope, lift(s, i)); } if (i) for (let k = 0; k < M; k++) { const a = (i - 1) * (M + 1) + k; ix.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 4)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}
export class Water {
  group = new THREE.Group(); lake: THREE.Mesh; bog: THREE.Mesh; lift = { value: 0 }; flow = { value: 1 }; sLift = { value: 0 }; sFlow = { value: 1 }; /** how far the river has run, added up */ phase = { value: 0 }; streams: THREE.Mesh[] = []; river: THREE.Mesh;
  constructor(t: Terrain) {
    const g = new THREE.PlaneGeometry(700, 640, 1, 1); g.rotateX(-Math.PI / 2); g.translate(330, 0, 570); const vs = 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }';
    this.lake = new THREE.Mesh(g, mat(vs, LAKE_FS, { ...WU, ...SKYU, uBog: { value: 0 } })); this.lake.frustumCulled = false; this.lake.renderOrder = 800;
    const b = new THREE.PlaneGeometry(BOG.rx * 2.1, BOG.rz * 2.1); b.rotateX(-Math.PI / 2); b.translate(BOG.x, 0, BOG.z); this.bog = new THREE.Mesh(b, mat(vs, LAKE_FS, { ...WU, ...SKYU, uBog: { value: 1 } })); this.bog.position.y = BOG.y - 0.12; this.bog.renderOrder = 801;
    const rm = (l: any, f: any) => mat(RIV_VS, RIV_FS, { ...WU, ...SKYU, uLift: l, uFlow: f, uPh: this.phase }, { side: THREE.DoubleSide });
    this.river = new THREE.Mesh(ribbon(t.river, (s) => s.bed, 5, 6, (_s, i) => 1 - Math.max(0, (i - t.river.length + 60) / 60)), rm(this.lift, this.flow)); const out = new THREE.Mesh(ribbon(t.outlet, (s) => s.bed, 4, 5, (_s, i) => Math.min(1, i / 40)), rm(this.lift, this.flow));
    for (const m of [this.river, out]) { m.frustumCulled = false; m.renderOrder = 802; this.group.add(m); }
    for (const s of t.streams) { const m = new THREE.Mesh(ribbon(s.s, (q) => q.bed, 0.9, 3), rm(this.sLift, this.sFlow)); m.renderOrder = 803; this.streams.push(m); this.group.add(m); }
    this.group.add(this.lake, this.bog);
  }
}
export { G };
