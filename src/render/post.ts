import * as THREE from 'three';
import { COMMON, FS, G, LIGHTING, SKYFN, VS_FS, rawMat } from './glsl';

export const PU = {
  uDepth: { value: null as any }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uScene: { value: null as any }, uVol: { value: null as any }, uHist: { value: null as any }, uCur: { value: null as any }, uBloom: { value: null as any },
  uPx: { value: new THREE.Vector2() }, uVPx: { value: new THREE.Vector2() }, uSteps: { value: 20 }, uInd: { value: new THREE.Vector4(0, 0, 0, 0) }, uJit: { value: new THREE.Vector2() }, uReset: { value: 1 },
  uExpo: { value: 1 }, uGrade: { value: new THREE.Vector4(0.9, 0.12, 1, 0) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uFx: { value: new THREE.Vector4(0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4(0, 0, 0, 0) }, uGamma: { value: 1 }, uSharp: { value: 0.75 }, uFire: { value: new THREE.Vector4(0, 0, 0, 0) }, uAspect: { value: 1.7 }, uFallT: { value: null as any }, uFallOn: { value: 0 },
  uAo: { value: null as any }, uAPx: { value: new THREE.Vector2() }, uAoN: { value: 0 }, uLens: { value: new THREE.Vector4() }, uAoF: { value: 0 },
};
const WP = 'uniform highp sampler2D uDepth; uniform mat4 uInv; vec3 wpos(vec2 u,float z){ vec4 q=uInv*vec4(vec3(u,z)*2.-1.,1.); return q.xyz/q.w; }';
const VOL = COMMON + SKYFN + LIGHTING + WP + /* glsl */`varying vec2 vUv; uniform int uSteps; uniform vec4 uInd;
float hg(float c,float g){ float g2=g*g; return (1.-g2)/(12.566*pow(max(1.+g2-2.*g*c,1e-3),1.5)); }
void main(){ float z=texture(uDepth,vUv).r; vec3 P=wpos(vUv,z), rd=P-uCam; float L=length(rd); rd/=L; L=min(L,uFog.w); float c=dot(rd,uKeyDir); float ph=hg(c,.72)*.62+hg(c,.12)*.5; ph*=.8; float j=fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034); float T=1.,tp=0.; vec3 S=vec3(0.); float N=float(uSteps); vec3 amb=uFogCol*.86+uAmbUp*.04;
  for(int i=0;i<uSteps;i++){ float t=L*pow((float(i)+j)/N,1.65); float dt=t-tp; tp=t; vec3 p=uCam+rd*t; float h=texelFetch(uHgt,ivec2(clamp(p.xz+1024.,0.,2047.)),0).r; float ab=max(p.y-h,0.); float can=canopy(p.xz);
    float n=vn3(vec3(p.x*.03-uDrift.x,p.y*.06,p.z*.03-uDrift.y)); float lo=exp(-max(p.y-uFog.z,0.)/uFog.y); float d=uFog.x*(.32+1.5*lo*(.35+1.3*n)+1.35*exp(-ab*.22)*smoothstep(.2,.75,n)*lo); d*=smoothstep(uInd.w*.7,uInd.w+.01,t);
    float sh=textureLod(uTSh,wuv(p.xz),0.).r; vec3 q=(uShM0*vec4(p,1.)).xyz; vec2 a=abs(q.xy-.5); if(max(a.x,a.y)<.49&&q.z<1.) sh*=texture(uSh0,q-vec3(0.,0.,.001)); else { q=(uShM1*vec4(p,1.)).xyz; a=abs(q.xy-.5); if(max(a.x,a.y)<.49&&q.z<1.) sh*=texture(uSh1,q-vec3(0.,0.,.002)); else sh*=1.-.72*can*exp(-ab*.05); }
    vec3 I=uKeyCol*sh*ph*2.+amb*mix(1.,.42,can*exp(-ab*.07))+vec3(.75,.85,1.)*uEnv2.z*.35;
    for(int k=0;k<4;k++){ float R=uLP[k].w; if(R<=0.) continue; vec3 e=uLP[k].xyz-p; float l2=dot(e,e); if(l2<R*R*1.7) I+=uLC[k]*.16/(.55+l2)*(1.-l2/(R*R*1.7)); }
    if(uSpP.w>0.){ vec3 e=p-uSpP.xyz; float l=length(e); float ca=dot(e/l,uSpD.xyz); I+=uSpC*.12*smoothstep(uSpD.w,1.,ca)/(1.+l*l*.02); }
    float A=1.-exp(-d*dt); S+=T*A*I; T*=1.-A; if(T<.002) break; }
  if(T>1.-.0012) T=1.; gl_FragColor=vec4(S,T); }`;
/** Ambient occlusion from the depth picture alone: how much of the sky over a dot do its neighbours hide? */
const AO = /* glsl */`precision highp float; varying vec2 vUv; uniform highp sampler2D uDepth; uniform vec4 uLens; uniform vec2 uPx; uniform int uAoN; uniform float uAoF;
float vz(float z){ return uLens.z*uLens.w/(uLens.w-z*(uLens.w-uLens.z)); }
vec3 vp(vec2 u){ float d=vz(textureLod(uDepth,u,0.).r); return vec3((u*2.-1.)*uLens.xy*d,-d); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ /* the middle of a dot of the full picture; on the border between two, rounding would decide which one is meant */ vec2 at=(floor(gl_FragCoord.xy)*2.+1.5)*uPx; float z=textureLod(uDepth,at,0.).r; if(z>.99999||z<.0605){ gl_FragColor=vec4(1.); return; } vec3 P=vp(at); float D=-P.z;
  vec3 a=vp(at+vec2(uPx.x,0.))-P,b=P-vp(at-vec2(uPx.x,0.)),c=vp(at+vec2(0.,uPx.y))-P,d=P-vp(at-vec2(0.,uPx.y)); vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(d.z)?c:d; vec3 N=normalize(cross(dx,dy)); N=normalize(N+normalize(-P)*.25);
  /* a hand's width close by, whole crowns far away */ float R=.55+.035*D, R2=R*R; vec2 pr=R/(D*uLens.xy)*.5; pr*=min(1.,.16/max(pr.y,1e-4)); float n=float(uAoN), rot=6.2832*fract(ign(gl_FragCoord.xy)+uAoF*.618034), j=fract(ign(gl_FragCoord.yx+31.)+uAoF*.754878), s=0.;
  for(int i=0;i<uAoN;i++){ float t=(float(i)+j)/n, q=rot+float(i)*2.39996; vec3 v=vp(at+vec2(cos(q),sin(q))*pr*t*t)-P; float vv=dot(v,v),vn=dot(v,N); s+=max(1.-vv/R2,0.)*max(vn-.012*D*.15-.01,0.)/sqrt(vv+1e-4); }
  gl_FragColor=vec4(vec3(clamp(1.-s*2.1/n,0.,1.)),1.); }`;
const COMP = COMMON + SKYFN + WP + /* glsl */`varying vec2 vUv; uniform sampler2D uScene,uVol,uAo; uniform vec2 uVPx,uAPx; uniform int uAoN; uniform vec4 uInd;
float lin(float z){ return 1./max(1.0001-z,1e-5); }
void main(){ float z=texture(uDepth,vUv).r; vec3 c=texture(uScene,vUv).rgb; float l=lin(z); vec2 b=(floor(vUv/uVPx-.5)+.5)*uVPx; vec4 v=vec4(0.); float ws=0.; for(int j=0;j<2;j++)for(int i=0;i<2;i++){ vec2 u=b+vec2(i,j)*uVPx; vec2 f=1.-abs(vUv-u)/uVPx; float w=max(f.x*f.y,.01)/(.02+abs(lin(texture(uDepth,u).r)-l)/l); v+=texture(uVol,u)*w; ws+=w; } v/=ws;
  if(uAoN>0&&z<.99999){ vec2 k=(floor(vUv/uAPx-.5)+.5)*uAPx; float o=0.,w0=0.; for(int j=0;j<2;j++)for(int i=0;i<2;i++){ vec2 u=k+vec2(i,j)*uAPx; vec2 f=1.-abs(vUv-u)/uAPx; float w=max(f.x*f.y,.01)/(.02+abs(lin(textureLod(uDepth,u+uAPx*.25,0.).r)-l)/l); o+=textureLod(uAo,u,0.).r*w; w0+=w; } o/=w0;
    /* it hides the sky, not the sun, and never a flame */ float Y=dot(c,vec3(.25,.65,.1)), K=dot(uKeyCol,vec3(.25,.65,.1)); o=mix(o,1.,.55*smoothstep(K*.06,K*.35,Y)); o=mix(o,1.,smoothstep(K+1.,K*2.+3.,Y)); vec3 al=clamp(c/(Y+1e-4)*.35,0.,.8); c*=mix(vec3(o),vec3(1.),al*(1.-o)*.6); }
  vec3 P=wpos(vUv,z); vec3 rd=P-uCam; float L=length(rd); rd/=L; float T=1.; vec3 F=vec3(0.); if(z<.99999){ float D=max(L-uFog.w,0.); float hm=.5*(P.y+uCam.y); float k=uFog.x*(.32+1.1*exp(-max(hm-uFog.z,0.)/(uFog.y*1.6))); T=exp(-D*k); vec3 fc=mix(uFogCol,skyGrad(normalize(vec3(rd.x,max(rd.y,.03),rd.z))),.55); F=fc*(1.-T); }
  /* one invalid number would be kept by the smoothing, and grow by a dot with every frame */ c=c*T+F; c=c*v.a+v.rgb; if(any(isnan(c))||any(isinf(c))) c=F; if(any(isnan(c))||any(isinf(c))) c=vec3(0.); gl_FragColor=vec4(clamp(c,vec3(0.),vec3(60.)),1.); }`;
const TAA = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D uCur,uHist; uniform highp sampler2D uDepth; uniform mat4 uInv,uPrev; uniform vec2 uPx; uniform float uReset;
vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 it(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
void main(){ vec3 c=tm(texture2D(uCur,vUv).rgb); if(uReset>.5){ gl_FragColor=vec4(it(c),1.); return; } vec3 m=vec3(0.),s=vec3(0.); float zb=1.; vec2 bo=vec2(0.); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j)*uPx; vec3 q=tm(texture2D(uCur,vUv+o).rgb); m+=q; s+=q*q; float z=texture2D(uDepth,vUv+o).r; if(z<zb){ zb=z; bo=o; } } m/=9.; s=sqrt(max(s/9.-m*m,0.));
  vec4 w=uInv*vec4(vec3(vUv+bo,zb)*2.-1.,1.); w/=w.w; vec4 p=uPrev*w; vec2 h=p.xy/p.w*.5+.5-bo; float ok=step(0.,h.x)*step(h.x,1.)*step(0.,h.y)*step(h.y,1.)*step(0.,p.w); if(texture2D(uDepth,vUv).r<.0605){ h=vUv; ok=1.; } vec2 vel=(h-vUv)/uPx; vec3 H=tm(texture2D(uHist,h).rgb); H=clamp(H,m-s*1.35,m+s*1.35); float a=mix(1.,mix(.085,.2,clamp(length(vel)*.05,0.,1.)),ok); vec3 o=it(mix(H,c,a)); if(any(isnan(o))||any(isinf(o))) o=it(c); gl_FragColor=vec4(o,1.); }`;
const DOWN = 'precision highp float; varying vec2 vUv; uniform sampler2D uCur; uniform vec2 uPx; uniform float uReset,uExpo; void main(){ vec3 c=texture2D(uCur,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=texture2D(uCur,vUv+o*uPx).rgb; } c/=8.; /* what shines glows; what is merely lit hardly does */ if(uReset>1.5){ c=min(c,vec3(24.)); float b=max(c.r,max(c.g,c.b))*uExpo; c*=mix(.2,1.5,smoothstep(1.1,4.5,b)); } gl_FragColor=vec4(c,1.); }';
const UP = 'precision highp float; varying vec2 vUv; uniform sampler2D uCur; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.7854; vec2 o=vec2(cos(a),sin(a)); c+=texture2D(uCur,vUv+o*uPx*1.6).rgb; } gl_FragColor=vec4(c/8.,1.); }';
const FIN = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D uCur,uBloom,uFallT; uniform vec2 uPx; uniform float uExpo,uGamma,uSharp,uAspect,uReset,uFallOn; uniform vec4 uGrade,uFx,uFx2; uniform vec3 uTint;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 film(vec3 x){ x=max(x,0.); vec3 a=x*(2.43*x+.03),b=x*(2.36*x+.62)+.14; return clamp(a/b,0.,1.); }
// uFx: cold, dim, blur, wobble   uFx2: time, damage, fever, blink
void main(){ vec2 u=vUv; vec2 q=(u-.5)*vec2(uAspect,1.); float r=length(q); if(uFx.w>0.) u+=vec2(sin(u.y*9.+uFx2.x*1.1),cos(u.x*8.+uFx2.x*.9))*.007*uFx.w;
  vec3 c=texture2D(uCur,u).rgb; vec3 nb=texture2D(uCur,u+vec2(uPx.x,0.)).rgb+texture2D(uCur,u-vec2(uPx.x,0.)).rgb+texture2D(uCur,u+vec2(0.,uPx.y)).rgb+texture2D(uCur,u-vec2(0.,uPx.y)).rgb; vec3 hi=c+(c-nb*.25)*uSharp; c=clamp(hi,min(c,nb*.25)*.7,max(c,nb*.25)*1.35); if(uFallOn>.5){ vec4 f=texture2D(uFallT,u); c=c*(1.-f.a)+f.rgb; }
  vec3 bl=texture2D(uBloom,u).rgb; if(uFx.z>0.) c=mix(c,bl,clamp(uFx.z*smoothstep(.12,.75,r+uFx.z*.25),0.,.94)); c+=bl*.085; c*=uExpo;
  float L=dot(c,vec3(.2126,.7152,.0722)); float sc=smoothstep(.09,.004,L)*uGrade.z; c=mix(c,vec3(L)*vec3(.72,.92,1.25),sc*.72); c*=uTint; c=film(c*1.04); float l=dot(c,vec3(.25,.65,.1)); c=mix(vec3(l),c,uGrade.x*(1.-.55*uFx.x*smoothstep(.1,.8,r))); float gk=max(0.,c.g-max(c.r,c.b)); c.g-=gk*.3; c.r+=gk*.05; c=mix(c,c*c*(3.-2.*c),uGrade.y);
  c*=1.-.32*smoothstep(.45,1.1,r); c*=1.-uFx.y*smoothstep(.18,.85,r); if(uFx.x>.01){ float f=vn(u*vec2(9.*uAspect,9.))*.5+vn(u*vec2(27.*uAspect,27.))*.3+vn(u*vec2(80.*uAspect,80.))*.2; float e=smoothstep(1.05-.5*uFx.x,1.25-.35*uFx.x,r+f*.55); c=mix(c,vec3(.6,.68,.74)*(.35+.65*l+.1),e*.55*uFx.x); }
  if(uFx2.y>0.) c=mix(c,vec3(l*.7,.02,.015),uFx2.y*smoothstep(.25,.95,r)*.7); if(uFx2.z>0.) c=mix(c,c*vec3(1.12,.98,.8),uFx2.z); c*=1.-uFx2.w;
  c=pow(max(c,0.),vec3(1./2.2)); c=pow(c,vec3(1./uGamma)); c+=(h21(gl_FragCoord.xy+fract(uFx2.x)*61.)-.5)*(1.6/255.+uGrade.w); gl_FragColor=vec4(c,1.); }`;

export class Post {
  main!: THREE.WebGLRenderTarget; vol!: THREE.WebGLRenderTarget; ao!: THREE.WebGLRenderTarget; aoN = 0; comp!: THREE.WebGLRenderTarget; hist: THREE.WebGLRenderTarget[] = []; bl: THREE.WebGLRenderTarget[] = []; w = 0; h = 0; flip = 0;
  pAo = new FS(rawMat(VS_FS, AO, PU)); pVol = new FS(rawMat(VS_FS, VOL, { ...G, ...PU })); pComp = new FS(rawMat(VS_FS, COMP, { ...G, ...PU })); pTaa = new FS(rawMat(VS_FS, TAA, PU)); pDown = new FS(rawMat(VS_FS, DOWN, PU)); pUp = new FS(rawMat(VS_FS, UP, PU, { blending: THREE.AdditiveBlending, transparent: true })); pFin = new FS(rawMat(VS_FS, FIN, PU));
  reset = true; prevVP = new THREE.Matrix4(); /** rain and snow: too quick and small for the anti-aliasing, so they are laid over its result */ falling: THREE.Scene | null = null; private fallRT: THREE.WebGLRenderTarget | null = null;
  size(w: number, h: number, volDiv: number) {
    if (w === this.w && h === this.h && this.vd === volDiv) return; this.vd = volDiv; this.w = w; this.h = h; this.dispose(); const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false } as const;
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, depthTexture: d }); const vw = Math.max(2, Math.round(w / volDiv)), vh = Math.max(2, Math.round(h / volDiv));
    this.ao = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...o, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.vol = new THREE.WebGLRenderTarget(vw, vh, o); this.comp = new THREE.WebGLRenderTarget(w, h, o); this.hist = [new THREE.WebGLRenderTarget(w, h, o), new THREE.WebGLRenderTarget(w, h, o)]; let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { this.bl.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), o)); a >>= 1; b >>= 1; } this.reset = true;
  }
  private vd = 0;
  dispose() { for (const t of [this.main, this.vol, this.ao, this.comp, this.fallRT, ...this.hist, ...this.bl]) t?.dispose(); this.fallRT = null; this.main?.depthTexture?.dispose(); this.hist = []; this.bl = []; }
  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, vpNoJit: THREE.Matrix4, taa: boolean, steps: number, target: THREE.WebGLRenderTarget | null = null) {
    PU.uDepth.value = this.main.depthTexture; PU.uInv.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert(); PU.uSteps.value = steps; PU.uAspect.value = this.w / this.h;
    PU.uAoN.value = this.aoN; if (this.aoN) { const t = Math.tan(cam.fov * Math.PI / 360); PU.uLens.value.set(t * cam.aspect, t, cam.near, cam.far); PU.uAoF.value = G.uEnv2.value.w; PU.uPx.value.set(1 / this.w, 1 / this.h); PU.uAPx.value.set(1 / this.ao.width, 1 / this.ao.height); PU.uAo.value = this.ao.texture; this.pAo.render(r, this.ao); }
    this.pVol.render(r, this.vol); PU.uScene.value = this.main.texture; PU.uVol.value = this.vol.texture; PU.uVPx.value.set(1 / this.vol.width, 1 / this.vol.height); this.pComp.render(r, this.comp); let out = this.comp;
    if (taa) { PU.uCur.value = this.comp.texture; PU.uHist.value = this.hist[this.flip].texture; PU.uPrev.value.copy(this.prevVP); PU.uPx.value.set(1 / this.w, 1 / this.h); PU.uReset.value = this.reset ? 1 : 0; this.pTaa.render(r, this.hist[1 - this.flip]); this.flip = 1 - this.flip; out = this.hist[this.flip]; } this.prevVP.copy(vpNoJit); this.reset = false;
    const wet = !!this.falling && this.falling.children.some((c) => c.visible); PU.uFallOn.value = wet ? 1 : 0;
    if (wet) { this.fallRT ??= new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); PU.uFallT.value = this.fallRT.texture; cam.updateProjectionMatrix(); const col = new THREE.Color(), al = r.getClearAlpha(), a0 = r.autoClear; r.getClearColor(col); r.setClearColor(0, 0); r.setRenderTarget(this.fallRT); r.clear(true, false, false); r.autoClear = false; r.render(this.falling!, cam); r.autoClear = a0; r.setClearColor(col, al); }
    let src = out; for (let i = 0; i < this.bl.length; i++) { PU.uCur.value = src.texture; PU.uPx.value.set(1 / src.width, 1 / src.height); PU.uReset.value = i === 0 ? 2 : 0; this.pDown.render(r, this.bl[i]); src = this.bl[i]; }
    const ac = r.autoClear; r.autoClear = false; for (let i = this.bl.length - 1; i > 0; i--) { PU.uCur.value = this.bl[i].texture; PU.uPx.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.pUp.render(r, this.bl[i - 1]); } r.autoClear = ac;
    PU.uCur.value = out.texture; PU.uBloom.value = this.bl[0].texture; PU.uPx.value.set(1 / this.w, 1 / this.h); this.pFin.render(r, target);
  }
}
