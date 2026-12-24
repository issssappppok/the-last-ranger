import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { hash2 } from '../core/rng';
import { F_BARKED, F_BURNT, F_FELLED, CELL, CN, SPECIES, Sp, Trees } from '../world/trees';
import { HALF, BOG, ISLAND } from '../world/layout';
import type { Biome } from '../world/biome';
import type { Terrain } from '../world/terrain';
import { bogE } from '../world/terrain';
import { COMMON, FS, G, VS_FS, mat, rawMat } from './glsl';
import { Geo } from './geo';
import { TL, PL, Tex } from './textures';
import { VARS, buildTree, variantOf } from './treeModels';

const TREE_VS = /* glsl */`
attribute vec4 aT; varying vec3 vP, vN; varying vec2 vU; varying vec4 vT; varying vec4 vI;
uniform float uH, uStiff;
#ifndef CAPTURE
attribute vec4 iA, iB; uniform vec4 uFade, uFall; // in0,in1,out0,out1; x,z,angle,direction
#endif
void main(){
  vec3 p=position, n=normal; vU=uv; vT=aT;
  #ifdef CAPTURE
    vP=p; vN=n; vI=vec4(.35,1.,0.,clamp(p.y/uH,0.,1.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  #else
    float hn=clamp(p.y/uH,0.,1.); p*=vec3(iA.w,iA.w*(.9+.2*iB.y),iA.w); float c=cos(iB.x),s=sin(iB.x); p.xz=mat2(c,-s,s,c)*p.xz; n.xz=mat2(c,-s,s,c)*n.xz;
    float g=gust(iA.xz), st=uWind.z*uStiff, ph=iB.y*40.; float lie=0.; vec2 b=uWind.xy*(g*.8+.25*sin(uTime*(1.1+iB.y*.6)+ph)*g); p.xz+=b*st*hn*hn*.11; 
    float fl=aT.y*uWind.z*.0085*(.3+g); p+=fl*vec3(sin(uTime*2.7+ph+p.y*1.7+p.x),1.1*sin(uTime*3.9+ph*1.3+p.x*1.9+p.z),sin(uTime*3.1+ph+p.z*2.3));
    if(uFall.z>0.&&distance(iA.xz,uFall.xy)<.06){ vec2 fd=vec2(sin(uFall.w),cos(uFall.w)); float ca=cos(uFall.z),sa=sin(uFall.z),q=dot(p.xz,fd),h=p.y-.35; p.xz+=fd*(q*ca+h*sa-q); p.y=.35+h*ca-q*sa; q=dot(n.xz,fd); h=n.y; n.xz+=fd*(q*ca+h*sa-q); n.y=h*ca-q*sa; p.xz+=fd*.5*sa; lie=4.; }
    p+=iA.xyz; vP=p; vN=n; float d=distance(iA.xz,uCam.xz);
    vI=vec4(iB.y+2.*iB.z+lie,1.-smoothstep(uFade.z,uFade.w,d),1.-smoothstep(uFade.x,uFade.y,d),hn);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    if(vI.y<=0.||vI.z>=1.) gl_Position=vec4(2.,2.,2.,0.);
  #endif
}`;
const LEAF_FN = /* glsl */`
uniform sampler2DArray uTree; varying vec3 vP, vN; varying vec2 vU; varying vec4 vT; varying vec4 vI; float gL=0.;
bool holes(float a, float n){ float k=smoothstep(.5,2.4,gL); return a*(1.+gL*.055)<mix(.42,.1+.78*n,k); }
/** returns linear albedo and alpha; seasonal foliage lives here so near trees and impostors agree */
vec4 treeTex(vec2 u, float L, float rnd, out float leaf){
  vec4 t=texture(uTree,vec3(u,L)); leaf=step(5.5,L); if(leaf<.5) return vec4(t.rgb*t.rgb,1.);
  vec2 a=dFdx(u)*512., b=dFdy(u)*512.; float l=.5*log2(max(max(dot(a,a),dot(b,b)),1.)); gL=l; vec3 c=t.rgb*t.rgb;
  if(L>7.5&&L<10.5){ float gr=step(c.r*1.02,c.g); float id=clamp((t.g-.45)/.42,0.,1.); id=fract(id*3.7+rnd*.7);
    if(gr>.5&&id>uEnv.z*1.04) t.a=0.;
    if(gr>.5){ vec3 su=L<8.5?vec3(.46,.57,.4):L<9.5?vec3(.34,.46,.31):vec3(.33,.45,.36); vec3 sp=vec3(.66,.83,.42); vec3 au=L<8.5?vec3(1.85,1.12,.3):L<9.5?mix(vec3(1.75,.62,.26),vec3(1.5,.8,.25),rnd):vec3(.85,.62,.36);
      float k=smoothstep(rnd*.35+id*.3,rnd*.35+id*.3+.34,uEnv.w); vec3 tn=mix(mix(sp,su,smoothstep(.55,.95,uEnv.z)),au,k); c*=tn*(.75+.5*id); } }
  else if(L>5.5&&L<7.5) c*=mix(vec3(.72,.8,.78),vec3(1.12,1.08,.82),rnd);
  return vec4(c,t.a);
}
float snowOn(vec2 u, float leaf, vec3 N, vec3 P){ float s=uEnv.x; if(s<.01) return 0.; float n=vn(P.xz*2.3+P.y*1.7)*.65+vn(P.zx*7.+P.y*5.)*.35; return leaf>.5? smoothstep(.42,.86,s*.8+.75*(n-.5)+.22*N.y)*.82 : smoothstep(.35,.8,N.y*.7+s*.35+.3*(n-.5))*s; }
`;
const TREE_FS = LEAF_FN + /* glsl */`
void main(){
  float n=fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034); if(n>=vI.y||n<vI.z) discard;
  /* the instance carries three things in one number: a random share, whether the bark was peeled, whether it lies felled */
  float hb=vI.w*uHm, rn=vI.x, lie=step(3.5,rn); rn-=4.*lie; float peel=step(1.5,rn); rn-=2.*peel; if(lie>.5&&hb<.32) discard;
  float leaf, LL=floor(vT.x+.5), dist=distance(vP,uCam); vec2 U=vU; vec3 N=normalize(vN); if(!gl_FrontFacing&&LL<5.5) N=-N; float ao=vT.z;
  vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec2 ux=dFdx(vU),uy=dFdy(vU);
  if(LL<5.5&&abs(det)>1e-12&&dist<(uPom>.5?45.:16.)){ /* bark is carved: the eye slides into its cracks, and they carry their own shade */
    vec3 gu=(ux.x*r1+uy.x*r2)/det, gv=(ux.y*r1+uy.y*r2)/det; float dep=(LL<.5?.014:LL<1.5?.026:LL<3.5?.0045:LL<4.5?.012:.016)*min(1.,uHm*.12), k=smoothstep(9.,5.,dist); float sz=float(textureSize(uTree,0).x), lod=max(.5*log2(max(max(dot(ux,ux),dot(uy,uy))*sz*sz,1e-6)),0.);
    if(uPom>.5&&k>0.){ vec3 E=(vP-uCam)/dist; vec2 st=vec2(dot(E,gu),dot(E,gv))/max(abs(dot(E,N)),.3)*dep*k; float st1=1./min(uPom,12.), h=1.,h0=1.,y=1.,q=0.; for(int i=0;i<12;i++){ if(q>=1.) break; h0=y-h; q+=st1; y=1.-q; h=textureLod(uTree,vec3(vU+st*q,LL),lod).a; if(h>=y) break; } q=max(q-st1*clamp((h-y)/max(h-y+max(h0,0.),1e-4),0.,1.),0.); U=vU+st*q; }
    float e=exp2(lod)/sz*1.3, h=textureLod(uTree,vec3(U,LL),lod).a, hu=textureLod(uTree,vec3(U+vec2(e,0.),LL),lod).a-h, hv=textureLod(uTree,vec3(U+vec2(0.,e),LL),lod).a-h; vec3 b=(hu*gu+hv*gv)/e*dep*1.5; float bl=length(b); N=normalize(N-b*min(1.,1.6/max(bl,1e-4))); ao*=mix(1.,.3+1.*smoothstep(.05,.7,h),.85*smoothstep(45.,14.,dist)); }
  vec4 t=treeTex(U,LL,rn,leaf); if(leaf>.5&&holes(t.a,fract(n*5.37+vP.y*3.1))) discard;
  vec3 c=t.rgb; float tr=leaf*.6;
  if(leaf<.5&&vT.x>1.5&&vT.x<2.5){ float f=vn(vU*vec2(31.,4.6)), rb=1.-smoothstep(.45,1.55,hb+1.3*(vn(vU*vec2(8.,1.9)+3.)-.5)); c=mix(c,mix(vec3(.02,.0175,.0155),vec3(.12,.11,.096),smoothstep(.4,.8,f)),rb*.95); }
  if(leaf<.5){ float cg=1.-smoothstep(.06,.5,hb+.16*(vn(vU*vec2(13.,3.))-.5)); c=mix(c,vec3(.046,.039,.026),cg*.7); ao*=1.-.5*cg; }
  if(peel>.5&&leaf<.5){ float e=hb+.09*(vn(vU*vec2(11.,2.))-.5); c=mix(c,mix(vec3(.12,.05,.022),vec3(.27,.135,.062),vn(vU*vec2(26.,7.))),smoothstep(.7,.72,e)*smoothstep(1.52,1.5,e)); }
  if(leaf<.5){ float ms=smoothstep(.42,.9,vn(vP.xz*2.+vP.y)+.35*(-N.z)+.5*exp(-hb*.55)-.18)*exp(-hb*.18)*step(vT.x,4.5); c=mix(c,vec3(.075,.11,.028)*(.6+.8*vn(vP.xy*9.)),ms*.85); c*=1.-.35*uEnv.y; }
  if(leaf>.5) c*=(.68+.64*vn3(vP*vec3(1.1,1.5,1.1)))*mix(1.,.6+.8*vn3(vP*vec3(3.9,4.7,3.9)),1.-smoothstep(3.6,5.4,gL));
  c=mix(c,vec3(.72,.77,.84),snowOn(vU,leaf,N,vP));
  float can=canopy(vP.xz)*(1.-smoothstep(.25,.92,vI.w)); ao*=mix(1.,.5,can);
  float sh=keyShadow(vP,N,1.7); if(leaf>.5) sh*=mix(1.,.55+.45*vT.z,.7);
  gl_FragColor=vec4(shade(c,N,vP,mix(.95,.7,uEnv.y),tr,ao,sh),1.);
}`;
const SHADOW_FS = LEAF_FN + 'void main(){ float leaf; float L=floor(vT.x+.5); if(L>5.5){ vec4 t=treeTex(vU,L,mod(vI.x,2.),leaf); if(t.a<.42) discard; } gl_FragColor=vec4(1.); }';
const CAP_FS = LEAF_FN + /* glsl */`layout(location=1) out highp vec4 gN;
void main(){ float leaf; vec4 t=treeTex(vU,floor(vT.x+.5),.35,leaf); if(leaf>.5&&t.a*(1.+gL*.1)<.42) discard; vec3 N=normalize(vN); if(leaf>.5) t.rgb*=(.68+.64*vn3(vP*vec3(1.1,1.5,1.1)))*(.6+.8*vn3(vP*vec3(3.9,4.7,3.9))); vec3 c=mix(t.rgb,vec3(.72,.77,.84),snowOn(vU,leaf,N,vP)); gl_FragColor=vec4(sqrt(c),1.); gN=vec4(N*.5+.5,leaf>.5?vT.z*.85+.15:vT.z); }`;

const IMP_VS = /* glsl */`
attribute vec4 iA, iB; attribute vec2 iC; varying vec3 vP; varying vec2 vU; varying vec4 vK, vR; varying float vF, vH; uniform vec2 uImp; uniform float uRows;
void main(){
  vec3 b=iA.xyz; vec3 toC=uCam-b; float d=length(toC.xz); float H=iC.y*iA.w*(.9+.2*iB.y), W=iC.x*iA.w; vec2 h=toC.xz/max(d,.01);
  float el=atan(uCam.y-b.y-H*.5,d); float up=step(.32+.18*(iB.y-.5),el); float ce=mix(1.,.819,up),se=mix(0.,.574,up);
  vec3 R=vec3(h.y,0.,-h.x); vec3 U=vec3(-h.x*se,ce,-h.y*se);
  float g=gust(b.xz); vec2 q=position.xy; vec3 p=b+vec3(0.,H*.5,0.)+R*q.x*2.*W+U*q.y*H; p.xz+=uWind.xy*uWind.z*.045*g*(q.y+.5)*(q.y+.5);
  vP=p; float az=atan(h.x,h.y)-iB.x; az=az/6.2831853*8.; vK=vec4(floor(az),fract(az),up,iB.z); vU=q+.5; vR=vec4(cos(iB.x),sin(iB.x),iB.y,iB.w); vH=q.y+.5;
  vF=smoothstep(uImp.x,uImp.y,d); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(vF<=0.) gl_Position=vec4(2.,2.,2.,0.);
}`;
const IMP_FS = /* glsl */`
uniform sampler2D uAt, uAn; uniform float uRows; varying vec3 vP; varying vec2 vU; varying vec4 vK, vR; varying float vF, vH;
void main(){
  vec2 k=vec2(16.,uRows), gx=dFdx(vU), gy=dFdy(vU); float n=fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034); if(n>=vF) discard;
  float m=fract(n*7.13+.37); float a=mod(vK.x+step(m,smoothstep(.25,.75,vK.y)),8.); vec2 u=(vec2(a+8.*vK.z,vK.w)+clamp(vU,.004,.996))/vec2(16.,uRows);
  vec4 t=textureGrad(uAt,u,gx/k,gy/k); vec2 dx=gx*vec2(128.,256.); float l=max(0.,.5*log2(max(dot(dx,dx),1e-4))); if(smoothstep(.12,.66,t.a*(1.+l*.22))<=fract(n*3.71+.13)) discard; vec4 q=textureGrad(uAn,u,gx/k,gy/k); vec3 N=normalize(q.xyz/max(t.a,.3)*2.-1.); N.xz=mat2(vR.x,-vR.y,vR.y,vR.x)*N.xz;
  vec3 c=t.rgb/max(t.a,.3); c*=c; c*=.82+.36*vR.z; float can=canopy(vP.xz)*(1.-smoothstep(.2,.85,vH)); float ao=clamp(q.a/max(t.a,.3),0.,1.)*mix(1.,.5,can);
  float sh=texture(uTSh,wuv(vP.xz)).r*mix(.62,1.,ao)*mix(1.,.45,can); sh*=mix(1.,keyShadow(vP,N,1.),step(distance(vP,uCam),uShP.z*.9));
  gl_FragColor=vec4(shade(c,N,vP,.95,.45,ao,sh),1.);
}`;

const ROCK_VS = /* glsl */`attribute vec4 iA, iB; varying vec3 vP, vN, vO; varying float vF; uniform vec4 uFade; void main(){ float c=cos(iB.x),s=sin(iB.x); vec3 p=position*vec3(1.,iB.y,1.)*iA.w,n=normalize(normal*vec3(1.,1./iB.y,1.)); p.xz=mat2(c,-s,s,c)*p.xz; n.xz=mat2(c,-s,s,c)*n.xz; vO=position*iA.w; vP=p+iA.xyz; vN=n; vF=1.-smoothstep(uFade.z,uFade.w,distance(iA.xz,uCam.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); if(vF<=0.) gl_Position=vec4(2.,2.,2.,0.); }`;
export const TRI = /* glsl */`uniform sampler2DArray uGnd, uGndN;
vec4 tri(vec3 p, vec3 n, float L, float s, out vec3 N){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec4 a=texture(uGnd,vec3(p.zy*s,L)),b=texture(uGnd,vec3(p.xz*s,L)),c=texture(uGnd,vec3(p.xy*s,L));
  vec2 na=texture(uGndN,vec3(p.zy*s,L)).xy*2.-1.,nb=texture(uGndN,vec3(p.xz*s,L)).xy*2.-1.,nc=texture(uGndN,vec3(p.xy*s,L)).xy*2.-1.; N=normalize(n+w.x*vec3(0.,na.y,na.x)+w.y*vec3(nb.x,0.,nb.y)+w.z*vec3(nc.x,nc.y,0.)); vec4 t=a*w.x+b*w.y+c*w.z; return vec4(t.rgb*t.rgb,t.a); }`;
const ROCK_FS = TRI + /* glsl */`varying vec3 vP, vN, vO; varying float vF;
void main(){ float n=fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034); if(n>=vF) discard; vec3 N; vec4 t=tri(vO*1.+3.,normalize(vN),5.,.42,N); vec3 c=t.rgb; float can=canopy(vP.xz); float mn=vn3(vP*1.1)*.6+vn3(vP*4.3)*.28+vn3(vP*13.)*.12; float m=smoothstep(.62,.78,N.y*.42+.34*can+1.1*(mn-.5)+.24); vec3 Nm; vec4 ms=tri(vP,normalize(vN),1.,.5,Nm); c=mix(c,ms.rgb*1.05,m*.95); c*=.8+.4*vn3(vP*.8+5.); N=normalize(mix(N,Nm,m)); c*=1.-.35*uEnv.y*(1.-m*.5); float s=smoothstep(.3,.7,N.y*.8+.3*(vn(vP.xz*4.)-.5))*uEnv.x*mix(1.,.55,can); c=mix(c,vec3(.74,.79,.86),s); float ao=mix(1.,.5,can)*(.55+.45*smoothstep(-.6,.5,N.y)); gl_FragColor=vec4(shade(c,N,vP,mix(.95,.45,uEnv.y),0.,ao,keyShadow(vP,N,1.5)),1.); }`;

const UND_VS = /* glsl */`attribute vec4 aT, iA, iB; varying vec3 vP, vN; varying vec2 vU; varying vec3 vL; uniform float uR; uniform float uFern; uniform vec4 uGrow;
void main(){ vec3 p=position; float d=distance(iA.xz,uCam.xz); float ri=uR*iB.w; float f=smoothstep(ri,ri*.78,d); float c=cos(iB.x),s=sin(iB.x); float bury=step(fract(iB.y*13.7)*.9,1.-uEnv.x*(uFern>.5?.97:.72)); p*=iA.w*f; p.y*=(uFern>.5?1.-.62*uGrow.z:1.-.22*uGrow.z)*(.82+.36*iB.y); p.y-=uEnv2.x*(uFern>.5?.9:.62); p.xz=mat2(c,-s,s,c)*p.xz; float h=position.y;
  float g=gust(iA.xz), w=uWind.z*.028*(.35+g); vec2 b=uWind.xy*w*h*h*iA.w*(uFern>.5?.5:1.); b+=w*.35*h*vec2(sin(uTime*3.1+iA.x*2.+iB.y*20.),cos(uTime*2.6+iA.z*2.+iB.y*17.))*iA.w; p.xz+=b;
  vec2 q=iA.xz-uCam.xz; float k=smoothstep(.95,.15,length(q)); p.xz+=normalize(q+.001)*k*h*.45; p.y*=1.-.55*k;
  vP=p+iA.xyz; vec3 n=normal; n.xz=mat2(c,-s,s,c)*n.xz; vN=n; vU=uv; vL=vec3(uFern>.5?iB.z:iB.z,iB.y,aT.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); if(f*bury<=.02) gl_Position=vec4(2.,2.,2.,0.); }`;
const UND_FS = /* glsl */`uniform sampler2DArray uPl; varying vec3 vP, vN; varying vec2 vU; varying vec3 vL; uniform vec4 uGrow;
void main(){ float L=floor(vL.x+.5); vec4 t=texture(uPl,vec3(vU,L)); vec2 a=dFdx(vU)*512.,b=dFdy(vU)*512.; float l=.5*log2(max(max(dot(a,a),dot(b,b)),1.)); float n0=fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034); if(t.a*(1.+l*.12)<mix(.4,.12+.6*n0,smoothstep(.8,2.6,l))||vU.y<(L==0.||L==3.?.4*n0*n0:.2*n0*vL.z)) discard; bool gr=L==0.||L==3.; if((uEnv.x>.05||gr)&&vP.y-hgt(vP.xz)<(uEnv.x>.05?.02+.15*n0:.13*n0)) discard; /* blades come out of the soil one by one, not along the edge of a card */ vec3 c=t.rgb*t.rgb;
  // x: green-up, y: autumn colour, z: dieback
  float ever=(L==2.||L==6.||L==9.||L==10.)?1.:0.; vec3 dry=vec3(dot(c,vec3(.35,.5,.15)))*vec3(1.75,1.3,.72); vec3 fr=c*vec3(.74,.8,.56);
  if(ever<.5) c=mix(mix(c,fr,uGrow.x*(1.-uGrow.y)),dry,clamp(uGrow.y*1.15-vL.y*.25+uGrow.z+uEnv.x*1.1,0.,1.)*.92); if(L==2.) c=mix(c,vec3(.17,.04,.03)*(.6+c.g*6.),uGrow.y*smoothstep(.2,.7,vL.y)*.8);
  /* no two tufts are the same green: some still carry last year's straw, some stand in the shade of the others */ if(L==0.||L==3.){ float h1=fract(vL.y*17.3),h2=vn(vP.xz*.23+4.); float y=dot(c,vec3(.3,.6,.1)); c=mix(vec3(y),c,.84); c*=mix(vec3(1.16,1.,.84),vec3(.86,.95,.84),smoothstep(.25,.75,h2)); c=mix(c,vec3(1.75,1.42,.86)*y,step(.72,h1)*.75*(.35+.65*smoothstep(.2,.9,vU.y))); }
  if(L==10.) c*=vec3(.62,.6,.5); c*=.62+.5*vL.y; c=mix(c,c*vec3(.86,.98,.92),fract(vL.y*7.7)); vec3 N=normalize(vN); float hh=vU.y; float s=uEnv.x*smoothstep(.35,.9,hh+.5*(vn(vP.xz*8.)-.5))*.8; c=mix(c,vec3(.72,.77,.84),s);
  float can=canopy(vP.xz); float rt=smoothstep(0.,.5,hh); float ao=mix(1.,.5,can)*vL.z*mix(uSoft>.5?.58:.36,1.,rt); gl_FragColor=vec4(shade(c*mix(uSoft>.5?.85:.7,1.,rt),N,vP,mix(.95,.6,uEnv.y),.5,ao,keyShadow(vP,N,1.6)*mix(.55,1.,rt)),1.); }`;

const LOG_VS = /* glsl */`attribute vec4 aT, iA, iB; varying vec3 vP, vN; varying vec2 vU; varying vec4 vT; varying float vF; uniform vec4 uFade;
void main(){ vec3 a=iA.xyz,b=iB.xyz,d=b-a; float l=length(d); d/=l; vec3 s=normalize(cross(d,vec3(0.,1.,0.))),u=cross(s,d); vec3 p=a+d*position.x*l+(u*position.y+s*position.z)*iA.w; vN=normalize(d*normal.x+u*normal.y+s*normal.z); vP=p; vU=vec2(uv.x,uv.y*l*.4); vT=aT; vT.w=iB.w; vF=1.-smoothstep(uFade.z,uFade.w,distance(a.xz,uCam.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(vF<=0.) gl_Position=vec4(2.,2.,2.,0.); }`;
const LOG_FS = TRI + /* glsl */`uniform sampler2DArray uTree; varying vec3 vP, vN; varying vec2 vU; varying vec4 vT; varying float vF;
void main(){ float n=fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034); if(n>=vF) discard; vec3 N=normalize(vN); vec4 t=texture(uTree,vec3(vU,vT.x)); vec3 c=t.rgb*t.rgb; float can=canopy(vP.xz); float m=smoothstep(.3,.75,N.y*.8+.5*(vn(vP.xz*2.6)-.5)+.12)*step(vT.w,.5); vec3 Nm; vec4 ms=tri(vP,N,1.,.6,Nm); c=mix(c,ms.rgb*1.2,m); N=normalize(mix(N,Nm,m)); c*=1.-.4*uEnv.y*(1.-m*.5); c=mix(c,vec3(.74,.79,.86),smoothstep(.35,.75,N.y+.2*(vn(vP.xz*5.)-.5))*uEnv.x*mix(1.,.6,can)); float ao=mix(1.,.42,can)*(.5+.5*smoothstep(-.8,.4,N.y)); gl_FragColor=vec4(shade(c,N,vP,.95,.0,ao,keyShadow(vP,N,1.5)),1.); }`;

class Inst {
  a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute; n = 0; geo: THREE.InstancedBufferGeometry; mesh: THREE.Mesh;
  constructor(src: THREE.BufferGeometry, m: THREE.Material, public cap: number) {
    this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = src.index; for (const k in src.attributes) this.geo.setAttribute(k, src.attributes[k]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iA', this.a); this.geo.setAttribute('iB', this.b); this.geo.instanceCount = 0; this.mesh = new THREE.Mesh(this.geo, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }
  push(x: number, y: number, z: number, s: number, p: number, q: number, r: number, t: number) { if (this.n >= this.cap) return; const k = this.n++ * 4, A = this.a.array as Float32Array, B = this.b.array as Float32Array; A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = s; B[k] = p; B[k + 1] = q; B[k + 2] = r; B[k + 3] = t; }
  flush() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const t of [this.a, this.b]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } }
}
export interface VegOpts { /** boughs that carry boughs */ fine: boolean; r0: number; r1: number; under: number; density: number; impCell: number; shadowR: number; }
const UC = 8;
interface UCell { x: number; z: number; y: number; cross: Float32Array; fern: Float32Array; flat: Float32Array; ver: number; }

export class Vegetation {
  group = new THREE.Group(); far = new THREE.Group(); shadow = new THREE.Group();
  lod0: Inst[] = []; lod1: Inst[] = []; shad: Inst[] = []; /** the same for the close-up shadow map: only what can throw a shadow into it */ shadowN = new THREE.Group(); private nearSh: { all: Inst; own: Inst; r: number; h: number }[] = [];
  rocks: Inst[] = []; logs: Inst; rockSh: Inst[] = []; logSh: Inst;
  cross: Inst; fern: Inst; flat: Inst; chunks: { mesh: THREE.Mesh; box: THREE.Box3; x: number; z: number }[] = [];
  atlasRT: THREE.WebGLRenderTarget; capScenes: { scene: THREE.Scene; cam: THREE.OrthographicCamera; mesh: THREE.Mesh }[] = [];
  fade0 = { value: new THREE.Vector4(-2, -1, 34, 40) }; fade1 = { value: new THREE.Vector4(34, 40, 100, 112) }; impR = { value: new THREE.Vector2(100, 112) }; uR = { value: 40 }; uGrow = { value: new THREE.Vector4() }; uFall = { value: new THREE.Vector4() }; /** the tree that is coming down, or lies where it fell */ fallI = -1;
  cells = new Map<number, UCell>(); frustum = new THREE.Frustum(); last = new THREE.Vector3(1e9, 0, 0); lastDir = new THREE.Vector3(); treeVer = -1; /** plants still waiting for their turn */ private more = false; dirtyVariant = 0;
  constructor(public r: THREE.WebGLRenderer, public t: Terrain, public b: Biome, public trees: Trees, tex: Tex, public o: VegOpts) {
    const uT = { value: tex.tree }, uP = { value: tex.plant }, gn = { uGnd: { value: tex.ground }, uGndN: { value: tex.groundN } };
    this.setRanges(o);
    for (let v = 0; v < VARS.length; v++) {
      const V = VARS[v], g0 = buildTree(V, 0, this.fine).build(), g1 = buildTree(V, 1).build(), H = SPECIES[V.sp].h, stiff = V.sp === Sp.Birch ? 1.5 : V.sp === Sp.Alder || V.sp === Sp.Young ? 0.8 : V.sp === Sp.Beech ? 0.55 : V.sp === Sp.Snag || V.sp === Sp.Burnt ? 0.3 : 1;
      const own = { uFall: this.uFall, uTree: uT, uH: { value: H }, uHm: { value: H }, uStiff: { value: stiff } }, fs = 'uniform float uHm;' + TREE_FS;
      const m0 = mat(TREE_VS, fs, { ...own, uFade: this.fade0 }, { side: THREE.DoubleSide }), m1 = mat(TREE_VS, fs, { ...own, uFade: this.fade1 }, { side: THREE.DoubleSide });
      const ms = mat(TREE_VS, SHADOW_FS, { ...own, uFade: { value: new THREE.Vector4(-2, -1, 900, 901) } }, { side: THREE.DoubleSide });
      const a = new Inst(g0, m0, 260), b1 = new Inst(g1, m1, 1500), s = new Inst(g1, ms, 1300); this.lod0.push(a); this.lod1.push(b1); this.shad.push(s); this.group.add(a.mesh, b1.mesh); this.shadow.add(s.mesh);
      const cs = new THREE.Scene(), mc = mat('#define CAPTURE\n' + TREE_VS, CAP_FS, own, { side: THREE.DoubleSide }); const cm = new THREE.Mesh(g0, mc); cm.frustumCulled = false; cs.add(cm); const cam = new THREE.OrthographicCamera(-V.hw, V.hw, V.h / 2, -V.h / 2, 0.1, 200); this.capScenes.push({ scene: cs, cam, mesh: cm });
    }
    // rocks
    const rm = mat(ROCK_VS, ROCK_FS, { ...gn, uFade: { value: new THREE.Vector4(-2, -1, 150, 172) } }), rs = mat(ROCK_VS, 'void main(){gl_FragColor=vec4(1.);}', { uFade: { value: new THREE.Vector4(-2, -1, 900, 901) } });
    for (let k = 0; k < 3; k++) { const g = rockGeo(k * 17 + 3); const a = new Inst(g, rm, 700), s = new Inst(g, rs, 300); this.rocks.push(a); this.rockSh.push(s); this.group.add(a.mesh); this.shadow.add(s.mesh); }
    const lg = new Geo(); lg.tube([[0, 0, 0], [0.33, 0.06, 0], [0.66, 0, 0.05], [1, 0, 0]], [1, 0.95, 0.86, 0.7], 9, TL.spruceBark, 2, 1, null, 1, true); const lgb = lg.build(); const lm = mat(LOG_VS, LOG_FS, { ...gn, uTree: uT, uFade: { value: new THREE.Vector4(-2, -1, 105, 122) } }), ls = mat(LOG_VS, 'void main(){gl_FragColor=vec4(1.);}', { uFade: { value: new THREE.Vector4(-2, -1, 900, 901) } });
    this.logs = new Inst(lgb, lm, 500); this.logSh = new Inst(lgb, ls, 300); this.group.add(this.logs.mesh); this.shadow.add(this.logSh.mesh);
    // undergrowth
    const cg = new Geo(); for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + 0.2, c = Math.cos(a) * 0.62, s = Math.sin(a) * 0.62, nx = -Math.sin(a) * 0.35, nz = Math.cos(a) * 0.35; cg.quad(cg.v(-c, -0.09, -s, nx, 0.9, nz, 0, 0), cg.v(c, -0.09, s, nx, 0.9, nz, 1, 0), cg.v(c + nx * 0.72, 1, s + nz * 0.72, nx, 0.9, nz, 1, 1), cg.v(-c + nx * 0.72, 1, -s + nz * 0.72, nx, 0.9, nz, 0, 1)); }
    const fg = new Geo(); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + 0.4 * Math.sin(k * 9), dx = Math.cos(a), dz = Math.sin(a), sx = -dz * 0.2, sz = dx * 0.2, P = [[0.02, 0], [0.3, 0.55], [0.66, 0.78], [1, 0.62]]; const id: number[][] = []; P.forEach(([d, h], q) => { const n = [dx * (0.3 - h * 0.3), 0.92, dz * (0.3 - h * 0.3)], ao = 0.45 + 0.55 * d; id.push([fg.v(dx * d - sx, h, dz * d - sz, n[0], n[1], n[2], 0, q / 3, 0, 0, ao), fg.v(dx * d + sx, h, dz * d + sz, n[0], n[1], n[2], 1, q / 3, 0, 0, ao)]); }); for (let q = 0; q < 3; q++) fg.quad(id[q][0], id[q][1], id[q + 1][1], id[q + 1][0]); }
    const tg = new Geo(); tg.quad(tg.v(-0.5, 0.05, -0.5, 0, 1, 0, 0, 0), tg.v(-0.5, 0.03, 0.5, 0, 1, 0, 0, 1), tg.v(0.5, 0.06, 0.5, 0, 1, 0, 1, 1), tg.v(0.5, 0.04, -0.5, 0, 1, 0, 1, 0));
    const um = (f: number) => mat(UND_VS, UND_FS, { uPl: uP, uR: this.uR, uFern: { value: f }, uGrow: this.uGrow }, { side: THREE.DoubleSide });
    this.cross = new Inst(cg.build(), um(0), 24000); this.fern = new Inst(fg.build(), um(1), 3000); this.flat = new Inst(tg.build(), um(0), 2600); this.group.add(this.cross.mesh, this.fern.mesh, this.flat.mesh);
    const pair = (all: Inst, r: number, h: number) => { const own = new Inst(all.geo, all.mesh.material as THREE.Material, all.cap); this.nearSh.push({ all, own, r, h }); this.shadowN.add(own.mesh); }; VARS.forEach((V, v) => pair(this.shad[v], V.hw * 1.15, V.h * 1.12)); for (const s of this.rockSh) pair(s, 1.6, 1.6); pair(this.logSh, 0, 0);
    this.atlasRT = this.makeAtlas(o.impCell); this.buildFar(); this.captureAll();
  }
  /** Picks for the close-up shadow map what lies in the beam of light that falls on it. */
  castNear(cam: THREE.OrthographicCamera) {
    const e = cam.matrixWorldInverse.elements, R = cam.right, f = this.uFall.value;
    for (const { all, own, r, h } of this.nearSh) {
      const A = all.a.array as Float32Array, B = all.b.array as Float32Array, a = own.a.array as Float32Array, b = own.b.array as Float32Array; let n = 0;
      for (let k = 0; k < all.n; k++) {
        const o = k * 4, x = A[o], y = A[o + 1], z = A[o + 2], s = A[o + 3], x1 = h ? x : B[o], y1 = h ? y + h * s : B[o + 1], z1 = h ? z : B[o + 2], m = h ? r * s : s;
        const u0 = e[0] * x + e[4] * y + e[8] * z + e[12], v0 = e[1] * x + e[5] * y + e[9] * z + e[13], u1 = e[0] * x1 + e[4] * y1 + e[8] * z1 + e[12], v1 = e[1] * x1 + e[5] * y1 + e[9] * z1 + e[13]; if (/* a tree on its way down reaches anywhere */ !(h && f.z !== 0 && Math.abs(f.x - x) < 0.02 && Math.abs(f.y - z) < 0.02) && (Math.max(u0, u1) < -R - m || Math.min(u0, u1) > R + m || Math.max(v0, v1) < -R - m || Math.min(v0, v1) > R + m)) continue;
        const q = n++ * 4; a[q] = x; a[q + 1] = y; a[q + 2] = z; a[q + 3] = s; b[q] = B[o]; b[q + 1] = B[o + 1]; b[q + 2] = B[o + 2]; b[q + 3] = B[o + 3];
      }
      own.n = n; own.flush();
    }
  }
  /** New distances, and a new atlas when its cells change size: it must never be drawn into with another cell size. */
  setRanges(o: VegOpts) { this.o = o; if (this.fine !== o.fine) { this.fine = o.fine; if (this.lod0.length) { VARS.forEach((V, v) => { if (V.sp !== Sp.Spruce && V.sp !== Sp.Young) return; const g = buildTree(V, 0, o.fine).build(), old = this.lod0[v].geo; this.capScenes[v].mesh.geometry.dispose(); this.capScenes[v].mesh.geometry = g; const n = new THREE.InstancedBufferGeometry(); n.index = g.index; for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setAttribute('iA', this.lod0[v].a); n.setAttribute('iB', this.lod0[v].b); n.instanceCount = old.instanceCount; this.lod0[v].geo = this.lod0[v].mesh.geometry = n; old.dispose(); }); if (this.cell === o.impCell) this.captureAll(); } } if (this.atlasRT && this.cell !== o.impCell) { this.atlasRT.dispose(); this.capRT?.dispose(); (this.capQ?.material as any)?.dispose?.(); this.capRT = null; this.capQ = null; this.atlasRT = this.makeAtlas(o.impCell); this.farMat.uniforms.uAt.value = this.atlasRT.textures[0]; this.farMat.uniforms.uAn.value = this.atlasRT.textures[1]; this.captureAll(); } this.fade0.value.set(-2, -1, o.r0 * 0.84, o.r0); this.fade1.value.set(o.r0 * 0.84, o.r0, o.r1 * 0.88, o.r1); this.impR.value.set(o.r1 * 0.88, o.r1); this.uR.value = o.under; this.last.set(1e9, 0, 0); }
  private fine = true; private cell = 0; private makeAtlas(cw: number) { this.cell = cw; return new THREE.WebGLRenderTarget(cw * 16, cw * 2 * VARS.length, { count: 2, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace }); }
  private capRT: THREE.WebGLRenderTarget | null = null; private capQ: FS | null = null;
  /** Renders one variant from 16 directions into the atlas, four samples a side. */
  capture(v: number) {
    const cw = this.cell, ch = cw * 2, c = this.capScenes[v], V = VARS[v], r = this.r, old = r.getRenderTarget(), ac = r.autoClear, col = new THREE.Color(); r.getClearColor(col); const al = r.getClearAlpha(); r.autoClear = false; r.setClearColor(0x000000, 0);
    const mm = this.atlasRT.textures; for (const t of mm) t.generateMipmaps = false;
    if (!this.capRT) { this.capRT = new THREE.WebGLRenderTarget(cw * 4, ch * 4, { count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, colorSpace: THREE.NoColorSpace }); this.capQ = new FS(rawMat(VS_FS, 'precision highp float; layout(location=1) out highp vec4 gN; varying vec2 vUv; uniform sampler2D uA,uB; uniform vec2 uPx; void main(){ vec4 a=vec4(0.),b=vec4(0.); for(int j=0;j<2;j++)for(int i=0;i<2;i++){ vec2 u=vUv+(vec2(i,j)*2.-1.)*uPx; vec4 p=texture(uA,u); a+=p; b+=texture(uB,u); } gl_FragColor=a*.25; gN=b*.25; }', { uA: { value: this.capRT.textures[0] }, uB: { value: this.capRT.textures[1] }, uPx: { value: new THREE.Vector2(1 / (cw * 4), 1 / (ch * 4)) } }, { glslVersion: THREE.GLSL3 })); this.capQ.material.glslVersion = null as any; }
    for (let e = 0; e < 2; e++) for (let a = 0; a < 8; a++) {
      const az = a / 8 * Math.PI * 2, el = e * 0.6109, k = a + e * 8; c.cam.position.set(Math.sin(az) * Math.cos(el) * 90, V.h / 2 + Math.sin(el) * 90, Math.cos(az) * Math.cos(el) * 90); c.cam.lookAt(0, V.h / 2, 0); c.cam.updateMatrixWorld();
      r.setRenderTarget(this.capRT); r.clear(); r.render(c.scene, c.cam); this.atlasRT.viewport.set(k * cw, v * ch, cw, ch); this.atlasRT.scissor.set(k * cw, v * ch, cw, ch); this.atlasRT.scissorTest = true; if (e === 1 && a === 7) for (const t of mm) t.generateMipmaps = true;
      this.capQ!.render(r, this.atlasRT);
    }
    r.setClearColor(col, al); r.autoClear = ac; r.setRenderTarget(old);
  }
  readonly kinds = VARS.length;
  captureAll() { for (let v = 0; v < VARS.length; v++) this.capture(v); this.dirtyVariant = 0; }
  /** Call when season uniforms moved; refreshes one variant per call. */
  captureNext() { this.capture(this.dirtyVariant); this.dirtyVariant = (this.dirtyVariant + 1) % VARS.length; return this.dirtyVariant === 0; }
  private buildFar() {
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    const m = mat(IMP_VS, IMP_FS, { uAt: { value: this.atlasRT.textures[0] }, uAn: { value: this.atlasRT.textures[1] }, uRows: { value: VARS.length }, uImp: this.impR }, { side: THREE.DoubleSide }); this.farMat = m;
    const S = 4, N = CN / S;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; const ch = { mesh, box: new THREE.Box3(), x: -HALF + (i + 0.5) * CELL * S, z: -HALF + (j + 0.5) * CELL * S, i, j }; this.fillChunk(ch); this.chunks.push(ch); this.far.add(mesh); }
  }
  farMat: THREE.ShaderMaterial;
  fillChunk(ch: any) {
    const S = 4, T = this.trees, id: number[] = []; for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) { const c = (ch.j * S + b) * CN + ch.i * S + a; for (let k = T.cellStart[c]; k < T.cellStart[c + 1]; k++) if (!(T.flags[T.items[k]] & F_FELLED)) id.push(T.items[k]); }
    const A = new Float32Array(id.length * 4), B = new Float32Array(id.length * 4), C = new Float32Array(id.length * 2); let y0 = 1e9, y1 = -1e9;
    id.forEach((q, k) => { const sp = T.flags[q] & F_BURNT ? Sp.Burnt : T.sp[q], v = variantOf(sp, q), V = VARS[v], y = T.y[q]; A.set([T.x[q], y, T.z[q], T.s[q]], k * 4); B.set([T.rot[q], hash2(q, 9), v, 0], k * 4); C.set([V.hw, V.h], k * 2); y0 = Math.min(y0, y); y1 = Math.max(y1, y + V.h * T.s[q] * 1.1); });
    const g = ch.mesh.geometry as THREE.InstancedBufferGeometry; g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 2)); g.instanceCount = id.length; (g as any)._maxInstanceCount = id.length;
    const h = CELL * S / 2 + 8; ch.box.min.set(ch.x - h, y0 === 1e9 ? 0 : y0, ch.z - h); ch.box.max.set(ch.x + h, y1 === -1e9 ? 1 : y1, ch.z + h); ch.n = id.length;
  }
  treeChanged(i: number) { const T = this.trees, a = clamp(Math.floor((T.x[i] + HALF) / (CELL * 4)), 0, CN / 4 - 1), b = clamp(Math.floor((T.z[i] + HALF) / (CELL * 4)), 0, CN / 4 - 1); this.fillChunk(this.chunks[b * (CN / 4) + a]); this.treeVer = -1; }

  update(cam: THREE.PerspectiveCamera, force = false) {
    const m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(m);
    for (const c of this.chunks) { c.mesh.visible = (c as any).n > 0 && this.frustum.intersectsBox(c.box); if (c.mesh.visible) c.mesh.renderOrder = 10 + Math.hypot(c.x - cam.position.x, c.z - cam.position.z) / 100; }
    const d = new THREE.Vector3(); cam.getWorldDirection(d); const moved = this.last.distanceToSquared(cam.position) > 1.2 || this.lastDir.dot(d) < 0.9985;
    const fresh = this.regrow(); if (!moved && !force && !fresh && !this.more && this.treeVer === this.trees.version) return;
    this.last.copy(cam.position); this.lastDir.copy(d); this.treeVer = this.trees.version; this.fillTrees(cam); this.fillUnder(cam);
  }
  /** Where feet or fire changed the ground, its plants are made anew. */
  private regrow(): boolean { const q = this.b.redo; if (q && !q.size) return false; if (!q || q.size > 2000) for (const c of this.cells.values()) c.ver = -1; else for (const k of q) { const c = this.cells.get((Math.floor(k / 256) - HALF / UC + 2000) * 4000 + (k % 256) - HALF / UC + 2000); if (c) c.ver = -1; } this.b.redo = new Set(); return true; }
  private fillTrees(cam: THREE.PerspectiveCamera) {
    const T = this.trees, cx = cam.position.x, cz = cam.position.z, R = this.o.r1 + 2, box = new THREE.Box3(), sR = this.o.shadowR;
    for (const l of [this.lod0, this.lod1, this.shad, this.rocks, this.rockSh]) for (const i of l) i.n = 0; this.logs.n = this.logSh.n = 0;
    const r = Math.ceil(Math.max(R, 170) / CELL), ci = Math.floor((cx + HALF) / CELL), cj = Math.floor((cz + HALF) / CELL), order: [number, number][] = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= CN || b >= CN) continue; order.push([Math.hypot(-HALF + (a + 0.5) * CELL - cx, -HALF + (b + 0.5) * CELL - cz), b * CN + a]); }
    order.sort((a, b) => a[0] - b[0]); const f0 = this.o.r0, f1 = this.o.r0 * 0.84;
    for (const [dc, c] of order) {
      if (dc > R + CELL) break; const a = c % CN, b = Math.floor(c / CN), x0 = -HALF + a * CELL, z0 = -HALF + b * CELL; const y = this.t.height(clamp(x0 + 16, -1023, 1023), clamp(z0 + 16, -1023, 1023)); box.min.set(x0 - 6, y - 24, z0 - 6); box.max.set(x0 + CELL + 6, y + 62, z0 + CELL + 6); const vis = this.frustum.intersectsBox(box);
      for (let k = T.cellStart[c]; k < T.cellStart[c + 1]; k++) {
        const i = T.items[k], fl = T.flags[i]; if (fl & F_FELLED && i !== this.fallI) continue; const dx = T.x[i] - cx, dz = T.z[i] - cz, dd = Math.sqrt(dx * dx + dz * dz); if (dd > R) continue;
        const sp = fl & F_BURNT ? Sp.Burnt : T.sp[i], v = variantOf(sp, i), rnd = hash2(i, 9) * 0.98, pl = fl & F_BARKED ? 1 : 0; if (vis) { if (dd < f0) this.lod0[v].push(T.x[i], T.y[i], T.z[i], T.s[i], T.rot[i], rnd, pl, 0); if (dd >= f1) this.lod1[v].push(T.x[i], T.y[i], T.z[i], T.s[i], T.rot[i], rnd, pl, 0); }
        if (dd < sR) this.shad[v].push(T.x[i], T.y[i], T.z[i], T.s[i], T.rot[i], rnd, 0, 0);
      }
    }
    T.nearRocks(cx, cz, 172, (i) => { const q = i * 6, R2 = T.rocks, x = R2[q], z = R2[q + 2], dd = Math.hypot(x - cx, z - cz); if (dd > 172) return; const k = i % 3; this.rocks[k].push(x, R2[q + 1], z, R2[q + 3], R2[q + 4], R2[q + 5], 0, 0); if (dd < 60) this.rockSh[k].push(x, R2[q + 1], z, R2[q + 3], R2[q + 4], R2[q + 5], 0, 0); });
    T.nearLogs(cx, cz, 122, (i) => { const q = i * 7, L = T.logs; this.logs.push(L[q], L[q + 1], L[q + 2], L[q + 6], L[q + 3], L[q + 4], L[q + 5], 0); if (Math.hypot(L[q] - cx, L[q + 2] - cz) < 60) this.logSh.push(L[q], L[q + 1], L[q + 2], L[q + 6], L[q + 3], L[q + 4], L[q + 5], 0); });
    for (const l of [this.lod0, this.lod1, this.shad, this.rocks, this.rockSh]) for (const i of l) i.flush(); this.logs.flush(); this.logSh.flush();
  }
  private fillUnder(cam: THREE.PerspectiveCamera) {
    const cx = cam.position.x, cz = cam.position.z, R = this.o.under, r = Math.ceil(R / UC), ci = Math.floor(cx / UC), cj = Math.floor(cz / UC), box = new THREE.Box3(); this.cross.n = this.fern.n = this.flat.n = 0;
    const put = (I: Inst, d: Float32Array, md: number) => { let n = d.length / 8; if (md > 6) { const lim = md / R; let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m * 8 + 7] > lim) lo = m + 1; else hi = m; } n = lo; } n = Math.min(n, I.cap - I.n); const A = I.a.array as Float32Array, B = I.b.array as Float32Array; for (let k = 0; k < n; k++) { const s = k * 8, o = I.n * 4; A[o] = d[s]; A[o + 1] = d[s + 1]; A[o + 2] = d[s + 2]; A[o + 3] = d[s + 3]; B[o] = d[s + 4]; B[o + 1] = d[s + 5]; B[o + 2] = d[s + 6]; B[o + 3] = d[s + 7]; I.n++; } };
    let made = 0; this.more = false;
    for (let ring = 0; ring <= r; ring++) for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const a = ci + i, b = cj + j, x = (a + 0.5) * UC, z = (b + 0.5) * UC; if (Math.hypot(x - cx, z - cz) > R + UC * 0.7 || Math.abs(x) > HALF - 8 || Math.abs(z) > HALF - 8) continue;
      const key = (b + 2000) * 4000 + a + 2000; let c = this.cells.get(key); if (!c || (c.ver < 0 && made < 5)) { if (c) made++; c = this.genCell(a, b); this.cells.set(key, c); } else if (c.ver < 0) this.more = true; /* the old plants stand until it is their turn */
      box.min.set(x - UC / 2 - 1, c.y - 5, z - UC / 2 - 1); box.max.set(x + UC / 2 + 1, c.y + 7, z + UC / 2 + 1); if (!this.frustum.intersectsBox(box)) continue; const md = Math.hypot(x - cx, z - cz) - UC * 0.71; put(this.cross, c.cross, md); put(this.fern, c.fern, md); put(this.flat, c.flat, md);
    }
    if (this.cells.size > 900) for (const [k, c] of this.cells) if (Math.hypot(c.x - cx, c.z - cz) > R * 2 + 30) this.cells.delete(k);
    this.cross.flush(); this.fern.flush(); this.flat.flush();
  }
  private genCell(a: number, b: number): UCell {
    const cr: number[][] = [], fe: number[][] = [], fl: number[][] = [], B = this.b, T = this.t, n = T.noise, x0 = a * UC, z0 = b * UC, mid = B.idx(x0 + UC / 2, z0 + UC / 2), open = smooth(0.35, 0.7, B.splat[mid * 4 + 1] / 255) * (1 - B.forest[mid] / 255), K = Math.round(330 * (this.o.density + Math.max(0, Math.min(1.4, this.o.density * 1.45) - this.o.density) * open)); /* a meadow is nothing but its grass, so it gets more of it where the picture is set to be cheap */
    for (let k = 0; k < K; k++) {
      const x = x0 + hash2(a * 131 + k, b * 177 - k, 5) * UC, z = z0 + hash2(a * 177 - k, b * 131 + k, 6) * UC, u = hash2(a + k * 17, b - k * 29, 7), v = hash2(a - k * 31, b + k * 13, 8), q = B.idx(x, z), d = B.dyn, s = B.splat;
      const under = d[q * 4 + 2] / 255, wear = d[q * 4] / 255, gravel = d[q * 4 + 3] / 255, grass = s[q * 4 + 1] / 255, moss = s[q * 4] / 255, mud = s[q * 4 + 2] / 255, wet = B.wet[q] / 255, f = B.forest[q] / 255;
      const ash = d[q * 4 + 1] > 188; /* burned this year: next to nothing stands in it */ if (u > (0.2 + 0.8 * under) * (1 - smooth(0.25, 0.62, wear)) * (1 - gravel * 0.85) || (ash && u > 0.05)) continue; const y = T.height(x, z); if (y < 0.12 && Math.abs(x - 330) < 420 && Math.abs(z - 560) < 330) continue;
      const rv = T.riverAt(x, z); if (rv && rv.d < rv.s.w - 0.3) continue; const bog = bogE(x, z, n); if (bog < 0.9 && y < BOG.y - 0.06) continue; const rot = v * 6.283, pn = n.n2(x / 14 + 60, z / 14), pf = n.n2(x / 19 - 33, z / 19 + 71), rr = hash2(k + a * 3, b * 5, 9), t = hash2(k * 7 + b, a * 3 + 1, 11);
      const rare = k % 3 === 0, rg = rare ? 0.62 + 0.38 * t : 0.24 + 0.4 * t * t; const C = (l: number, sc: number, r = rg) => cr.push([x, y, z, sc, rot, rr, l, r]), char = B.char(x, z);
      if (bog < 0.92) { if (v < 0.34) { if (rare) C(PL.cotton, 0.42 + 0.3 * rr, 0.6 + 0.4 * t); } else if (v < 0.6) C(PL.heather, 0.3 + 0.16 * rr); else if (v < 0.72 && y < BOG.y + 0.12) C(PL.reed, 1.0 + 0.7 * rr, 0.6 + 0.4 * t); else C(PL.moss, 0.26 + 0.18 * rr); }
      else if (ash) { if (rare) fl.push([x, y, z, 0.8 + rr, rot, rr, PL.litter, 0.6]); }
      else if (char > 0.35) { if (v < 0.4 * smooth(0.35, 0.7, char) + pn * 0.4) { if (rare) C(PL.fireweed, 0.85 + 0.7 * rr, 0.6 + 0.4 * t); } else if (v < 0.75) C(PL.grass, 0.42 + 0.36 * rr); else if (v < 0.83) { if (rare) fe.push([x, y, z, 0.5 + 0.4 * rr, rot, rr, PL.fern, 0.8]); } else if (rare) fl.push([x, y, z, 0.8 + rr, rot, rr, PL.litter, 0.6]); }
      else if (wet > 0.74 && f < 0.6 && mud < 0.7 && v < 0.5) { if (rare) C(PL.reed, 0.95 + 0.75 * rr, 0.6 + 0.4 * t); }
      else if (grass > 0.42) { if (pn > 0.28 && v < 0.12) C(PL.flower, 0.24 + 0.14 * rr); else if (v < 0.05) C(PL.leafplant, 0.3 + 0.2 * rr); else C(PL.grass, (0.3 + 0.3 * rr) * (0.8 + 0.55 * grass) * (1 + 0.45 * pf)); }
      else {
        if (pf > 0.08 && v < 0.2 + pf * 0.7) { if (rare && rr < 0.6) fe.push([x, y, z, 0.62 + 0.62 * hash2(k, a, 3), rot, rr, PL.fern, 0.55 + 0.45 * t]); } else if (pn > -0.12 && v < 0.62 + pn * 0.5) C(PL.bilberry, 0.28 + 0.2 * rr); else if (v < 0.72 + moss * 0.2) C(PL.moss, 0.18 + 0.18 * rr); else if (v < 0.87) { if (rare && rr < 0.6) fl.push([x, y, z, 0.7 + 1.0 * rr, rot, rr, PL.litter, 0.6]); } else if (v < 0.95) C(PL.leafplant, 0.22 + 0.16 * rr); else C(PL.grass, 0.3 + 0.2 * rr);
      }
    }
    const pack = (l: number[][]) => { l.sort((p, q) => q[7] - p[7]); const o = new Float32Array(l.length * 8); l.forEach((p, i) => o.set(p, i * 8)); return o; };
    return { x: x0 + UC / 2, z: z0 + UC / 2, y: T.height(x0 + UC / 2, z0 + UC / 2), cross: pack(cr), fern: pack(fe), flat: pack(fl), ver: 1 };
  }
}
/** Welded icosphere: shared vertices, so normals come out smooth and the buffers stay small. */
export function icosphere(detail: number): { p: number[][]; ix: number[] } {
  const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position as THREE.BufferAttribute, m = new Map<number, number>(), p: number[][] = [], ix: number[] = [];
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = (Math.round((x + 1) * 9999) * 20011 + Math.round((y + 1) * 9999)) * 20011 + Math.round((z + 1) * 9999); let j = m.get(k); if (j === undefined) { j = p.length; p.push([x, y, z]); m.set(k, j); } ix.push(j); } return { p, ix };
}
export function rockGeo(seed: number, detail = 6): THREE.BufferGeometry {
  const { p, ix } = icosphere(detail), pl: number[][] = []; for (let i = 0; i < 13; i++) { const a = hash2(i, seed) * 6.283, u = hash2(i, seed + 1) * 2 - 1, s = Math.sqrt(1 - u * u); pl.push([Math.cos(a) * s, u, Math.sin(a) * s, 0.66 + 0.3 * hash2(i, seed + 2)]); }
  const out = new Float32Array(p.length * 3); p.forEach(([x, y, z], i) => { let r = 1.06; for (const q of pl) { const d = x * q[0] + y * q[1] + z * q[2]; if (d > 0.01) r = Math.min(r, q[3] / d + 0.03); } r += 0.03 * Math.sin(x * 9 + seed) * Math.sin(y * 8) * Math.sin(z * 10); out[i * 3] = x * r; out[i * 3 + 1] = y * r; out[i * 3 + 2] = z * r; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export { G, COMMON, ISLAND, lerp };
