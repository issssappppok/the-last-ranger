import * as THREE from 'three';
import { mat, G } from './glsl';
/** cover, storm darkness, wind offset x/z */
export const SKYU = { uCloud: { value: new THREE.Vector4(0.3, 0, 0, 0) }, uStars: { value: 1 }, uMoonAge: { value: 0.5 }, uMoonA: { value: 1 }, uHalo: { value: 0 }, uCloudCol: { value: new THREE.Vector3(1, 1, 1) }, uCloudDk: { value: new THREE.Vector3(0.4, 0.4, 0.45) } };
export const CLOUDFN = /* glsl */`
uniform vec4 uCloud, uBolt; uniform vec3 uCloudCol, uCloudDk; uniform float uHalo;
float cfbm(vec2 p){ float s=0.,a=.52; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
/* what lightning adds to the clouds, most of it round the bolt */
vec3 flare(vec3 d){ return uEnv2.z<.001?vec3(0.):uEnv2.z*vec3(.5,.55,.7)*(.3+.5*vn(d.xz*3.+uCloud.zw)+1.1*uBolt.w*pow(max(dot(normalize(vec3(d.x,d.y*.5,d.z)),uBolt.xyz),0.),14.)); }
vec4 clouds(vec3 d){ if(d.y<.015) return vec4(0.); vec2 p=d.xz/(d.y+.11)*1.15+uCloud.zw; vec2 q=p+.5*vec2(vn(p*1.7),vn(p*1.7+9.)); float n=cfbm(q); float cv=uCloud.x; float th=mix(.86,.2,cv); float a=smoothstep(th,th+.24,n);
  float n2=cfbm(q+normalize(uSunDir.xz+.001)*.16); float lit=clamp(.55+(n-n2)*2.6,0.,1.); float hi=smoothstep(.45,.9,vn(p*vec2(.35,1.6)+20.)*.6+vn(p*vec2(.9,4.)+4.)*.4)*(.35*(1.-cv)+.25*uHalo);
  float s=max(dot(d,uSunDir),0.); vec3 c=mix(uCloudDk,uCloudCol,lit*(1.-.55*a*cv)); c+=uGlow*pow(s,10.)*(1.-a)*1.2; float fade=smoothstep(.015,.16,d.y); a=max(a,hi*.5)*fade; return vec4(c,a); }`;
const FSH = CLOUDFN + /* glsl */`varying vec3 vD; uniform float uStars, uMoonAge, uMoonA;
void main(){ vec3 d=normalize(vD); vec3 c=skyGrad(d); float st=0.; if(uStars>.01&&d.y>0.){ vec3 q=d*210.; vec3 i=floor(q); float h=h31(i); vec3 f=q-i-.5; float m=step(.9905,h); st=m*smoothstep(.42,.0,length(f+.3*(vec3(h31(i+1.),h31(i+2.),h31(i+3.))-.5)))*(.35+.65*fract(h*937.)); st*=.75+.25*sin(uTime*(2.+3.*fract(h*77.))+h*100.); vec3 mw=normalize(vec3(.55,.35,-.75)); float b=dot(d,mw)*3.4; b=exp(-b*b); st+=b*.05*vn(d.xz*7.+d.y*5.)*vn(d.zx*23.); st*=smoothstep(.0,.25,d.y); }
  vec4 cl=clouds(d); c+=vec3(.85,.92,1.)*st*uStars*.16*(1.-cl.a);
  float md=dot(d,uMoonDir); if(md>.9995&&uMoonA>.01){ vec3 r=normalize(cross(vec3(0.,1.,0.),uMoonDir)),up=cross(uMoonDir,r); vec2 p=vec2(dot(d,r),dot(d,up))/.0135; float l=dot(p,p); if(l<1.){ vec3 n=vec3(p,sqrt(1.-l)); float a=uMoonAge*6.2831853; vec3 s=vec3(sin(a),0.,-cos(a)); float lit=smoothstep(-.06,.16,dot(n,s)); float ma=.72+.28*vn(p*2.6+4.)-.22*smoothstep(.5,.75,vn(p*1.7+11.)); c=mix(c,vec3(.95,.93,.86)*(lit*ma*1.25+.006),uMoonA*smoothstep(1.,.93,l)); } }
  float sd=dot(d,uSunDir); c+=uKeyCol*step(0.,uSunDir.y+.02)*smoothstep(.99985,.99995,sd)*9.*(1.-cl.a);
  float ha=abs(acos(clamp(max(md*uMoonA,sd*step(.05,uSunDir.y)),-1.,1.))-.384); c+=(uHor*.35+.004)*uHalo*smoothstep(.022,.0,ha);
  c=mix(c,cl.rgb+flare(d),cl.a); float hz=exp(-max(d.y,0.)*9.); c=mix(c,uFogCol,clamp(hz*uFog.x*70.,0.,.92)); gl_FragColor=vec4(c,1.); }`;
export function makeSky(): THREE.Mesh {
  const g = new THREE.SphereGeometry(1, 32, 20); const m = mat('varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*50.,1.); gl_Position=p.xyww; }', FSH, SKYU, { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }); const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 900; return s;
}
/** Marches the height map towards the key light: long ridge shadows at dawn and dusk. */
export const TSHADOW_FS = /* glsl */`precision highp float; varying vec2 vUv; uniform highp sampler2D uH; uniform vec3 uDir;
float g(vec2 p){ ivec2 i=ivec2(clamp(p,0.,2047.)); return texelFetch(uH,i,0).r; }
void main(){ vec2 p=vUv*2048.; float h0=g(p)+2.5; if(uDir.y<=0.){ gl_FragColor=vec4(0.); return; } float s=1.,t=7.; vec2 d=uDir.xz; float l=length(d); d/=max(l,1e-4); float tn=uDir.y/max(l,1e-4); for(int i=0;i<54;i++){ vec2 q=p+d*t; if(q.x<0.||q.y<0.||q.x>2047.||q.y>2047.) break; float y=h0+tn*t-g(q); s=min(s,.5+y/(t*.035+1.5)); t*=1.105; } gl_FragColor=vec4(clamp(s,0.,1.)); }`;
export { G };
