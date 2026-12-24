import * as THREE from 'three';

const v3 = () => ({ value: new THREE.Vector3() }), v4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });
const tex = (): { value: any } => ({ value: null });
/** Uniforms shared by reference by every material in the game. */
export const G = {
  uTime: { value: 0 }, uCam: v3(), uWind: v4(1, 0, 3, 0),
  /** how far the air has carried things so far (x, z). Added up frame by frame: time times a wind that changes would tear the pattern apart. */
  uDrift: v4(),
  uKeyDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uKeyCol: v3(), uAmbUp: v3(), uAmbDn: v3(), uHor: v3(), uZen: v3(), uGlow: v3(), uSunDir: v3(), uMoonDir: v3(),
  uSh0: tex(), uSh1: tex(), uShM0: { value: new THREE.Matrix4() }, uShM1: { value: new THREE.Matrix4() }, uShP: v4(1 / 2048, 1 / 1024, 100, 1),
  uTSh: tex(), uCan: tex(), uDyn: tex(), uSplat: tex(), uHgt: tex(), uNrm: tex(),
  /** snow cover, wetness, broadleaf foliage 0..1, autumn 0..1 */
  uEnv: v4(0, 0, 1, 0),
  /** snow depth m, frost, lightning flash, frame counter */
  uEnv2: v4(0, 0, 0, 0),
  /** where the last bolt stood, seen from the eye */
  uBolt: v4(0, 1, 0, 0),
  uLP: { value: [v4().value, v4().value, v4().value, v4().value] }, uLC: { value: [v3().value, v3().value, v3().value, v3().value] },
  uTrk: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, uTrkN: { value: 0 },
  uSpP: v4(), uSpD: v4(0, 0, -1, 0.9), uSpC: v3(),
  /** fog: density, height falloff m, base height, max ray distance */
  uFog: v4(0.004, 30, 0, 260), uFogCol: v3(),
  /** soft shadows that widen with the height of what casts them; steps into the ground's relief */ uSoft: { value: 0 }, uPom: { value: 0 },
  uWaterY: { value: 0 }, uLakeIce: { value: 0 },
  /** the room nearest the eye: x, z, half sizes / cos, sin, floor, ceiling / how closed it is; and the windows that light it */
  uRm: v4(), uRm2: v4(1, 0, 0, 0), uRmK: { value: 0 }, uWin: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
export type Uni = Record<string, { value: any }>;

export const COMMON = /* glsl */`
#define PI 3.14159265
uniform float uTime; uniform vec3 uCam; uniform vec4 uWind, uDrift;
uniform vec3 uKeyDir, uKeyCol, uAmbUp, uAmbDn, uHor, uZen, uGlow, uSunDir, uMoonDir;
uniform vec4 uEnv, uEnv2, uShP, uFog; uniform vec3 uFogCol;
uniform sampler2D uTSh, uCan, uDyn, uSplat, uHgt, uNrm; uniform vec4 uRm, uRm2; uniform float uRmK, uPom;
float room(vec3 p){ if(uRmK<=0.) return 0.; vec2 d=p.xz-uRm.xy; vec2 q=abs(vec2(d.x*uRm2.x-d.y*uRm2.y,d.x*uRm2.y+d.y*uRm2.x)); return q.x<uRm.z&&q.y<uRm.w&&p.y>uRm2.z-.4&&p.y<uRm2.w?uRmK:0.; }
vec2 wuv(vec2 p){ return p/2048.+.5; }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
/* wind-packed snow: long low drifts across the wind, small ridges riding on them, grain on top; the slope of all that */
float drifts(vec2 p){ vec2 d=normalize(vec2(.83,.55)), q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x))); q.x+=1.3*vn(q*.31); float a=vn(q*vec2(.55,.16)), c=vn(q*vec2(1.9,.5)+7.)*2.-1., r=1.06-sqrt(c*c+.014); return a*.3+r*r*.04*smoothstep(.35,.75,a)+vn(p*5.3)*.008; }
vec2 driftN(vec2 p, float D){ float e=.05+.004*D; return (vec2(drifts(p+vec2(e,0.)),drifts(p+vec2(0.,e)))-drifts(p))/e*smoothstep(260.,30.,D); }
float glint(vec2 p, vec3 P, float D){ vec2 i=floor(p*190.); vec2 h=h22(i); vec3 n=normalize(vec3(h.x-.5,.55,h.y-.5)); vec3 V=normalize(uCam-P); return pow(max(dot(n,normalize(V+uKeyDir)),0.),500.)*smoothstep(12.,2.,D)*step(length(fract(p*190.)-.5),.4)*smoothstep(.25,1.4,uKeyCol.g); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float gust(vec2 p){ vec2 d=uWind.xy; float a=dot(p,d)*.021-uTime*.62, b=dot(p,vec2(-d.y,d.x))*.013;
  return .55+.29*sin(a+1.3*sin(b*1.7+uTime*.11))+.17*sin(a*2.7+b*3.1+1.7*sin(uTime*.23)); }
float hgt(vec2 p){ vec2 q=clamp(p+1024.-.5,vec2(0.),vec2(2046.99)); ivec2 i=ivec2(q); vec2 f=q-vec2(i);
  return mix(mix(texelFetch(uHgt,i,0).r,texelFetch(uHgt,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uHgt,i+ivec2(0,1),0).r,texelFetch(uHgt,i+ivec2(1,1),0).r,f.x),f.y); }
/* the same heights at every metre, but rounded in between instead of folded */
float cr(float a,float b,float c,float d,float t){ return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a))); }
float hs(vec2 p){ vec2 q=clamp(p+1024.-.5,vec2(1.),vec2(2045.)); ivec2 i=ivec2(q); vec2 f=q-vec2(i); float r[4]; for(int y=0;y<4;y++){ ivec2 k=i+ivec2(-1,y-1); r[y]=cr(texelFetch(uHgt,k,0).r,texelFetch(uHgt,k+ivec2(1,0),0).r,texelFetch(uHgt,k+ivec2(2,0),0).r,texelFetch(uHgt,k+ivec2(3,0),0).r,f.x); } return cr(r[0],r[1],r[2],r[3],f.y); }
/* the ground as it is drawn */
float gnd(vec2 p){ float h=hgt(p); if(uPom<.5) return h; float d=distance(vec3(p.x,h,p.y),uCam); return d<30.?mix(hs(p),h,smoothstep(18.,30.,d)):h; }
float canopy(vec2 p){ vec2 c=textureLod(uCan,wuv(p),0.).rg; return clamp(c.x+c.y*(.18+.82*uEnv.z),0.,1.); }
`;

/** Sky radiance without clouds or discs; used for ambient reflections and far fog. */
export const SKYFN = /* glsl */`
vec3 skyGrad(vec3 d){
  float y=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-y*3.6));
  float s=max(dot(d,uSunDir),0.); c+=uGlow*(.55*pow(s,5.)*exp(-y*2.2)+.9*pow(s,42.));
  float m=max(dot(d,uMoonDir),0.); c+=vec3(.006,.008,.012)*uShP.w*pow(m,24.);
  return c;
}`;

export const LIGHTING = /* glsl */`
uniform highp sampler2DShadow uSh0, uSh1; uniform mat4 uShM0, uShM1;
uniform vec4 uLP[4]; uniform vec3 uLC[4]; uniform vec4 uTrk[12]; uniform int uTrkN;
uniform vec4 uSpP, uSpD; uniform vec3 uSpC; uniform float uSoft;
float shOne(highp sampler2DShadow m, vec3 c, float q, float a){ return texture(m,vec3(c.xy+vec2(cos(a),sin(a))*q,c.z)); }
/* five steps out along a spiral, written out: Direct3D dislikes shadow lookups in a loop */
float shTap(highp sampler2DShadow m, vec3 c, float r, float rot){
  return .2*(shOne(m,c,r*.316228,rot)+shOne(m,c,r*.547723,rot+2.39996)+shOne(m,c,r*.707107,rot+4.79992)+shOne(m,c,r*.83666,rot+7.19988)+shOne(m,c,r*.948683,rot+9.59984)); }
/* Contact shadows are sharp, those of a crown twenty metres up are not. The map only answers "is something above this height?", so five
   questions with rising heights tell how far above the caster is; the sun's disc then sets the width. pm: map widths in a metre, tx: one dot. */
float shWide(highp sampler2DShadow m, vec3 c, float pm, float tx, float rot){
  const float Z=1./419.; float R=max(.17*pm,tx*1.5);
  float a=1.-shOne(m,c-vec3(0,0,.12*Z),R*.2,rot), b=1.-shOne(m,c-vec3(0,0,1.*Z),R*.45,rot+2.4), d=1.-shOne(m,c-vec3(0,0,3.2*Z),R*.65,rot+4.8), e=1.-shOne(m,c-vec3(0,0,8.5*Z),R*.85,rot+7.2), f=1.-shOne(m,c-vec3(0,0,17.*Z),R,rot+9.6);
  float top=max(max(a,b),max(d,max(e,f))); if(top<=0.) return 1.; float D=(a*.5+b*1.4+d*3.6+e*7.+f*9.)/top; float w=clamp(D*.0135*pm,tx*1.1,.3*pm); c.z-=w/pm*.8*Z;
  return .125*(shOne(m,c,w*.25,rot)+shOne(m,c,w*.433,rot+2.4)+shOne(m,c,w*.559,rot+4.8)+shOne(m,c,w*.661,rot+7.2)+shOne(m,c,w*.75,rot+9.6)+shOne(m,c,w*.829,rot+12.)+shOne(m,c,w*.901,rot+14.4)+shOne(m,c,w*.968,rot+16.8)); }
float keyShadow(vec3 P, vec3 N, float soft){
  float ts=textureLod(uTSh,wuv(P.xz),0.).r; if(ts<.004) return 0.;
  float rot=6.2831*fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034);
  vec3 Q=P+N*.05+uKeyDir*.04;
  vec3 c=(uShM0*vec4(Q,1.)).xyz; vec2 a=abs(c.xy-.5); float e=max(a.x,a.y);
  float s;
  if(e<.485&&c.z<1.){ s=uSoft>.5&&soft<1.25?shWide(uSh0,c-vec3(0,0,.0003),1./60.,uShP.x*.6,rot):shTap(uSh0,c-vec3(0,0,.0006),uShP.x*soft,rot); }
  else { c=(uShM1*vec4(Q+N*.12,1.)).xyz; a=abs(c.xy-.5); e=max(a.x,a.y);
    float far=1.; if(e<.49&&c.z<1.) far=shTap(uSh1,c-vec3(0,0,.0012),uShP.y*1.6,rot);
    s=far; }
  return s*ts;
}
float trunkShadow(vec3 P, vec3 L){
  float s=1.; vec2 a=P.xz,b=L.xz,d=b-a; float l=max(dot(d,d),1e-4);
  for(int i=0;i<uTrkN;i++){ vec2 q=uTrk[i].xy-a; float t=dot(q,d)/l; if(t<.03||t>.97) continue; float k=length(q-d*t); s*=smoothstep(uTrk[i].z*.55,uTrk[i].z*(1.15+.5*(1.-t)),k); }
  return s;
}
vec3 localLights(vec3 P, vec3 N, float wrap){
  vec3 c=vec3(0.);
  for(int i=0;i<4;i++){ float R=uLP[i].w; if(R<=0.) continue; vec3 d=uLP[i].xyz-P; float l2=dot(d,d); if(l2>R*R) continue;
    float l=sqrt(l2), w=1.-l2/(R*R); float a=w*w/(.35+l2); float n=max((dot(N,d/l)+wrap)/(1.+wrap),0.); if(i==0&&uTrkN>0) a*=trunkShadow(P,uLP[0].xyz); c+=uLC[i]*a*n; }
  if(uSpP.w>0.){ vec3 d=P-uSpP.xyz; float l=length(d); d/=l; float ca=dot(d,uSpD.xyz); if(ca>uSpD.w){ float k=(ca-uSpD.w)/(1.-uSpD.w); float a=(.1*smoothstep(0.,.25,k)+.9*smoothstep(.22,.8,k)*(.55+.45*smoothstep(.6,1.,k)))/(1.+l*l*.012)*smoothstep(uSpP.w,uSpP.w*.5,l); c+=uSpC*a*max((dot(N,-d)+wrap)/(1.+wrap),0.); } }
  return c;
}
uniform vec4 uWin[4];
/** Daylight through windows and doorways. */
vec3 winLight(vec3 P, vec3 N){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ if(uWin[i].w<=0.) continue; vec3 d=uWin[i].xyz-P; float l2=dot(d,d); s+=((uAmbUp*.6+uHor*.4)*vec3(1.,.93,.82)+uKeyCol*vec3(.085,.078,.062))*uWin[i].w*(.25+.75*max(dot(N,d)/sqrt(l2),0.))/(l2+.9); } return s+uAmbUp*.008; }
/** One lighting model for the whole world. alb linear, tr = translucency, ao = ambient visibility. */
vec3 shade(vec3 alb, vec3 N, vec3 P, float rough, float tr, float ao, float sh){
  vec3 V=normalize(uCam-P);
  float nl=dot(N,uKeyDir), wrap=tr*.55, d=mix(max((nl+wrap)/(1.+wrap),0.),.42,tr*.35); /* leaves hang every way: some always face the sun, and light comes through the others */
  float back=tr*pow(max(dot(-V,uKeyDir),0.),3.)*.75;
  vec3 key=uKeyCol*sh*(d+back);
  vec3 amb=mix(mix(uAmbDn,uAmbUp,N.y*.5+.5),uAmbUp,tr*.5)*ao;
  vec3 c=alb*(key+amb+localLights(P,N,.12+tr*.5));
  vec3 fl=vec3(.75,.85,1.)*uEnv2.z*(.35+.65*max(N.y*.6+.4*dot(N,normalize(vec3(.5,.6,-.4))),0.)); c+=alb*fl*ao;
  float g=1.-rough; if(g>.05){ vec3 H=normalize(V+uKeyDir); float p=exp2(1.+g*9.); float fr=.03+.6*pow(clamp(1.-dot(N,V),0.,1.),5.)*g;
    c+=uKeyCol*sh*pow(max(dot(N,H),0.),p)*p*.03*g*max(nl,0.); c+=mix(uHor,uZen,.4)*fr*g*ao*.7; }
  return c;
}
`;
/** Tiny helper: a ShaderMaterial wired to the shared uniforms. */
export function mat(vs: string, fs: string, uni: Uni = {}, opt: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: COMMON + vs, fragmentShader: COMMON + SKYFN + LIGHTING + fs, uniforms: { ...G, ...uni }, ...opt });
}
export function rawMat(vs: string, fs: string, uni: Uni = {}, opt: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: uni, ...opt });
}
/** Fullscreen triangle pass. */
export class FS {
  scene = new THREE.Scene(); cam = new THREE.Camera(); mesh: THREE.Mesh;
  constructor(public material: THREE.ShaderMaterial) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    material.depthTest = false; material.depthWrite = false; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  render(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) { r.setRenderTarget(target); r.render(this.scene, this.cam); }
}
export const VS_FS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
