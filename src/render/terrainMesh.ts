import * as THREE from 'three';
import { BOG, HALF } from '../world/layout';
import { HN, Terrain } from '../world/terrain';
import { BN, Biome } from '../world/biome';
import { FS, G, VS_FS, mat, rawMat } from './glsl';
import { TRI } from './vegetation';
import type { Tex } from './textures';

const Q = 32;       // quads per patch side
const VS = /* glsl */`attribute vec4 iP; uniform float uR0; varying vec3 vP; varying float vD;
void main(){ vec2 g=position.xz; float s=iP.z, k=iP.w; vec2 w=iP.xy+g*s/float(${Q}); float h=hgt(w); float d=distance(vec3(w.x,h,w.y),uCam); float r=uR0*exp2(k); float m=smoothstep(r*.72,r*.97,d); vec2 f=fract(g*.5)*2.; w-=f*m*s/float(${Q}); h=gnd(w); vP=vec3(w.x,h,w.y); vD=d; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
/** Up to four of these discard terrain where a cave mouth opens. */
const FSH = TRI + /* glsl */`varying vec3 vP; varying float vD; uniform vec4 uHole[3]; uniform float uWaterLine;
/* relief of the two layers that count most here: 1 is the top, 0 the deepest crack */
float rel(vec2 u, vec2 L, float m, vec2 lod){ vec2 s=1.+1.15*step(5.5,L)*step(L,vec2(6.5)); return mix(textureLod(uGnd,vec3(u*s.x*.42,L.x),lod.x).a,textureLod(uGnd,vec3(u*s.y*.42,L.y),lod.y).a,m); }
float deep(float L){ return L<.5?.045:L<1.5?.055:L<2.5?.04:L<3.5?.028:L<4.5?.045:L<6.5?.06:.035; }
vec4 lay(vec2 u, float L, float far){ float g=step(5.5,L)*step(L,6.5); u*=1.+1.15*g; vec4 a=texture(uGnd,vec3(u*.42,L)); vec4 b=texture(uGnd,vec3(mat2(.8,-.6,.6,.8)*u*.087,L)); if(g>.5){ /* stones seen from afar must not lie in rows */ vec4 a2=texture(uGnd,vec3(mat2(.36,.93,-.93,.36)*u*.35+vec2(.31,.77),L)); a=mix(a,a2,smoothstep(.42,.58,vn(u*.21)+.25*(vn(u*1.3)-.5))*smoothstep(5.,12.,vD)); a.rgb*=.86+.26*vn(u*.13+9.); } vec4 t=mix(a,b,mix(.28,.1,g)+.5*far*(1.-.7*g)); return vec4(t.rgb*t.rgb*(1.-.5*g),mix(a.a,b.a,.3*(1.-g))); }
vec3 nrm(vec2 u, float L){ return texture(uGndN,vec3(u*(L==6.?.903:.42),L)).xyz; }
float swell(vec2 u){ return vn(u*.42+3.)*.5+vn(u*1.25)*.32+vn(u*3.9)*.18; }
void main(){
  for(int i=0;i<3;i++){ vec3 q=(vP-uHole[i].xyz); if(uHole[i].w>0.&&dot(q,q)<uHole[i].w*uHole[i].w) discard; }
  vec2 u=vP.xz, w=wuv(u); vec4 nt=texture(uNrm,w); vec3 N; N.xz=nt.xy*2.-1.; N.y=sqrt(max(1.-dot(N.xz,N.xz),.02)); N=normalize(N);
  vec4 sp=texture(uSplat,w), dy=texture(uDyn,w); vec2 cn=texture(uCan,w).rg; float can=clamp(cn.x+cn.y*(.18+.82*uEnv.z),0.,1.);
  float far=smoothstep(18.,75.,vD), n1=vn(u*.9), n2=vn(u*3.7), nb=(n1-.5)*.8+(n2-.5)*.5;
  float slope=1.-N.y; float rock=smoothstep(.2,.34,slope+nb*.09); float wear=smoothstep(.22,.7,dy.r+nb*.35); float burn=smoothstep(.12,.55,dy.g+nb*.3); float grav=smoothstep(.3,.62,dy.a+nb*.4);
  float W[8]; W[1]=smoothstep(.25,.75,sp.r+nb*.55); W[2]=smoothstep(.25,.7,sp.g+nb*.5); W[3]=smoothstep(.35,.75,sp.b+nb*.4); W[4]=smoothstep(.25,.7,sp.a*(.45+.55*(1.-uEnv.z*.5))+nb*.5);
  // a bog is a carpet of peat moss on low swells, with bare wet peat in the hollows between them
  float bog=smoothstep(1.12,.86,length((u-vec2(${BOG.x}.,${BOG.z}.))/vec2(${BOG.rx}.,${BOG.rz}.))+.3*(vn(u*.045)-.5)), sw=0., hol=0.; vec2 sg=vec2(0.); if(bog>0.){ float s0=swell(u), e=.12+.004*vD; sg=vec2(swell(u+vec2(e,0.)),swell(u+vec2(0.,e)))-s0; sg*=bog*smoothstep(90.,20.,vD)/e; sw=smoothstep(.34,.5,s0)*bog; hol=smoothstep(.36,.27,s0)*bog; }
  W[1]=max(W[1]*(1.-bog),sw); W[2]*=1.-bog*(1.-.4*smoothstep(.5,.7,n1)); W[3]*=1.-.96*sw;
  W[0]=1.; W[0]*=1.-W[4]; W[0]*=1.-W[1]; W[4]*=1.-W[1]*.8; float k=1.-W[2]; W[0]*=k; W[1]*=k; W[4]*=k; k=1.-W[3]; W[0]*=k; W[1]*=k; W[2]*=k; W[4]*=k;
  k=1.-burn; W[0]*=k; W[1]*=k; W[2]*=k; W[4]*=k; W[7]=burn*(1.-W[3]*.5); k=1.-wear; W[0]*=k; W[1]*=k; W[2]*=k; W[4]*=k; W[7]*=k; W[3]=max(W[3]*k,wear);
  k=1.-grav; for(int i=0;i<8;i++) if(i!=5&&i!=6) W[i]*=k; W[6]=grav; k=1.-rock; for(int i=0;i<8;i++) if(i!=5) W[i]*=k; W[5]=rock;
  // near the eye the ground has real depth: the line of sight is followed down into it, then the sun's ray back up
  float dug=1.; vec2 gx=dFdx(u),gy=dFdy(u); { float k=smoothstep(13.,7.,vD)*(1.-smoothstep(.05,.5,uEnv.x))*(1.-smoothstep(.3,.8,W[5])); if(uPom>.5&&k>0.){
    vec2 L=vec2(0.); float a=-1.,b=-1.; for(int i=0;i<8;i++) if(i!=5){ if(W[i]>a){ b=a; L.y=L.x; a=W[i]; L.x=float(i); } else if(W[i]>b){ b=W[i]; L.y=float(i); } } float m=clamp(b,0.,1.)/max(a+max(b,0.),1e-3);
    float q=.5*log2(max(max(dot(gx,gx),dot(gy,gy)),1e-9))+log2(float(textureSize(uGnd,0).x)*.42); vec2 lod=max(vec2(q)+1.1*step(5.5,L)*step(L,vec2(6.5)),0.);
    float am=mix(deep(L.x),deep(L.y),m)*k; vec3 E=(vP-uCam)/vD; vec2 st=(E.xz+N.xz*max(-dot(E,N),0.))/max(-dot(E,N),.16)*am; float n=uPom, dz=1./n, h=1., t=0., h0=1., y=1.; float j=.35*fract(ign(gl_FragCoord.xy)+uEnv2.w*.618034);
    for(int i=0;i<26;i++){ if(float(i)>=n) break; h0=y-h; t=(float(i)+1.-j)*dz; y=1.-t; h=rel(u+st*t,L,m,lod); if(h>=y) break; }
    float f=clamp((h-y)/max(h-y+max(h0,0.),1e-4),0.,1.); t=max(t-dz*f,0.); u+=st*t; float top=1.-t; vec2 sd=uKeyDir.xz/max(uKeyDir.y,.3)*am; float s=0.; for(int i=1;i<=5;i++){ float z=float(i)*.12; s=max(s,(rel(u+sd*z,L,m,lod)-top-z)*(1.15-z)); } dug=1.-.85*k*smoothstep(.0,.22,s); } }
  vec3 c=vec3(0.); vec2 dn=vec2(0.); float gr=W[2]; float ao=0., hh=0., sum=0.; vec4 T[8];
  // A layer is read as soon as one dot of a group of four needs it: a graphics card finds the right sharpness from the neighbours.
  float near4[8]; for(int i=0;i<8;i++) near4[i]=W[i]+1.5*fwidth(W[i]);
  float mx=0.; for(int i=0;i<8;i++) if(near4[i]>.03&&i!=5){ T[i]=lay(u,float(i),far); if(W[i]>.03) mx=max(mx,W[i]+T[i].a*.6); }
  if(near4[5]>.03){ vec3 rn; T[5]=tri(vP,N,5.,.3,rn); if(W[5]>.03) mx=max(mx,W[5]+T[5].a*.6); }
  for(int i=0;i<8;i++) if(near4[i]>.03){ float q=W[i]>.03?max(W[i]+T[i].a*.6-mx+.24,0.):0.; vec3 b; if(i==5){ vec3 rn; tri(vP,N,5.,.3,rn); b=vec3((rn-N).xz*.5+.5,.9); } else b=nrm(u,float(i)); vec3 cc=T[i].rgb; if(i==3&&wear>.2) cc=mix(cc,cc*vec3(1.9,1.75,1.5)+.012,wear*(1.-.6*sp.b)); c+=cc*q; dn+=(b.xy*2.-1.)*q; ao+=b.z*q; hh+=T[i].a*q; sum+=q; }
  c/=sum; dn/=sum; ao/=sum; hh/=sum; { float k=smoothstep(26.,6.,vD); ao*=mix(1.,.45+.65*smoothstep(.05,.6,hh),k*step(.5,uPom)); u=vP.xz; } dn*=1.-far*.75; N=normalize(N+vec3(dn.x,0.,dn.y)*mix(.9,.2,gr));
  c=mix(c,c*vec3(.56,.74,.38)+vec3(.003,.006,.0),gr*uEnv.z*(1.-uEnv.w)*(1.-.6*wear));
  // a meadow is never one colour: dry rises, damp hollows, and tufts where the drawn ones end
  { float a1=vn(u*.031+3.)*.6+vn(u*.12+11.)*.4, a2=vn(u*vec2(1.9,2.3))*.55+vn(u*vec2(4.7,5.3)+5.)*.45; vec3 g2=c*mix(vec3(.7,.78,.74),vec3(1.22,1.1,.86),smoothstep(.28,.72,a1)); g2*=1.-.42*smoothstep(.62,.36,a2)*smoothstep(6.,30.,vD)*smoothstep(260.,60.,vD); g2*=1.+.75*smoothstep(14.,46.,vD)*(1.-.6*can); /* from afar one sees the blades' lit tips, not the thatch between them */ c=mix(c,g2,gr); }
  // peat moss: green where it is wet, ochre and wine red on the tops, redder in autumn, bleached when it dries out
  if(sw>0.){ float f4=vn(u*4.7+1.)*.6+vn(u*11.)*.4, a=vn(u*.31+7.)*.48+vn(u*1.1+2.)*.27+f4*.25, b=vn(u*.17+31.)*.4+vn(u*.8+9.)*.3+f4*.3; vec3 pm=mix(vec3(1.5,1.72,1.2),vec3(2.35,1.8,1.3),smoothstep(.36,.66,a)); pm=mix(pm,vec3(2.05,.8,1.),smoothstep(.5,.68,b+.1*(1.-uEnv.z))); pm*=.8+.4*f4; pm=mix(pm,vec3(dot(pm,vec3(.33)))*vec3(1.6,1.25,1.3),clamp(uEnv.w*.6,0.,.75)); c=mix(c,c*pm,sw*(1.-W[2])*(1.-wear)); }
  // season: summer drought bleaches grass, winter dulls everything
  c=mix(c,vec3(dot(c,vec3(.4,.45,.15)))*vec3(1.35,1.12,.72),clamp(uEnv.w*.55+uHole[2].w*0.,0.,1.)*W[2]);
  float wet=uEnv.y; float sh0=smoothstep(uWaterLine+.9,uWaterLine+.05,vP.y)*step(abs(u.x-330.),420.)*step(abs(u.y-560.),330.); wet=max(wet,sh0); float pud=smoothstep(.62,.8,wet*mix(.76,1.,W[3])+.36*(vn(u*.45)-.5)-hh*.35+W[3]*.18)*smoothstep(.06,.015,slope)*step(.35,uEnv.y+sh0*.5); { float h=hol*(1.-clamp(uEnv.w*1.3,0.,1.))*(1.-wear); wet=max(wet,h*.9); pud=max(pud,smoothstep(.55,.9,h+.25*(n2-.5))*.92); } N=normalize(N-vec3(sg.x,0.,sg.y)*.42*(1.-pud));
  c*=1.-.48*wet*(1.-.5*W[5]); float rough=mix(.97,mix(.74,.5,W[3]),wet); c=mix(c,c*.55,pud); rough=mix(rough,.09,pud); N=normalize(mix(N,vec3(0.,1.,0.),pud*.96));
  // snow lies deeper in the open, thin under spruce, trodden on paths
  float sd=uEnv.x*(1.18-.5*cn.x-.32*wear)+.34*(vn(u*.6)-.5)+.2*(n2-.5)+.12*(hh-.5)-slope*1.5; float sn=smoothstep(.3,.52,sd)*step(.01,uEnv.x)*(1.-sh0*step(uEnv2.x,.12)); if(sn>0.){ float drift=vn(u*vec2(.35,.9))*.5+vn(u*2.6)*.25; vec2 dv=driftN(u,vD)*(1.-.75*can)*(1.-.8*wear); vec3 Ns=normalize(vec3(nt.x*2.-1.-dv.x,1.,nt.y*2.-1.-dv.y)); float gl=glint(u,vP,vD); c=mix(c,vec3(.7,.75,.83)*(.9+.14*drift)+gl*2.4,sn); N=normalize(mix(N,Ns,sn)); rough=mix(rough,.82,sn); ao=mix(ao,1.,sn); }
  if(uEnv2.y>.01) c=mix(c,vec3(.62,.68,.74),uEnv2.y*.38*smoothstep(.45,.75,hh+n2*.3)*(1.-can*.7)*(1.-sn));
  float A=ao*mix(1.,.5,can)*nt.z; gl_FragColor=vec4(shade(c,N,vP,rough,0.,A,keyShadow(vP,vec3(0.,1.,0.),1.)*mix(dug,1.,sn)),1.);
}`;

export class TerrainMesh {
  mesh: THREE.Mesh; reflMesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; att: THREE.InstancedBufferAttribute; mat: THREE.ShaderMaterial;
  mm: Float32Array[] = []; dyn: THREE.DataTexture; can: THREE.DataTexture; uR0 = { value: 62 }; holes = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] };
  n = 0; dynVer = 1; private frustum = new THREE.Frustum(); private box = new THREE.Box3();
  constructor(r: THREE.WebGLRenderer, public t: Terrain, public b: Biome, tex: Tex) {
    const h = new THREE.DataTexture(t.h as any, HN, HN, THREE.RedFormat, THREE.FloatType); h.internalFormat = 'R32F'; h.minFilter = h.magFilter = THREE.NearestFilter; h.generateMipmaps = false; h.needsUpdate = true; G.uHgt.value = h;
    const nrt = new THREE.WebGLRenderTarget(HN, HN, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    const f = new FS(rawMat(VS_FS, /* glsl */`precision highp float; uniform highp sampler2D uH; varying vec2 vUv; float g(ivec2 p){ return texelFetch(uH,clamp(p,ivec2(0),ivec2(${HN - 1})),0).r; }
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float l=g(p-ivec2(1,0)),r=g(p+ivec2(1,0)),d=g(p-ivec2(0,1)),t=g(p+ivec2(0,1)),c=g(p); vec3 n=normalize(vec3(l-r,2.,d-t)); float o=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; ivec2 q=ivec2(round(vec2(cos(a),sin(a))*5.)); o+=clamp((g(p+q)-c)/5.,0.,1.); } gl_FragColor=vec4(n.xz*.5+.5,clamp(1.-o*.16,.3,1.),1.); }`, { uH: G.uHgt })); f.render(r, nrt); r.setRenderTarget(null); G.uNrm.value = nrt.texture;
    const dt = (a: Uint8Array, fmt: any) => { const x = new THREE.DataTexture(a as any, BN, BN, fmt, THREE.UnsignedByteType); x.minFilter = THREE.LinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; x.unpackAlignment = 1; x.needsUpdate = true; return x; };
    G.uSplat.value = dt(b.splat, THREE.RGBAFormat); this.dyn = dt(b.dyn, THREE.RGBAFormat); G.uDyn.value = this.dyn; this.can = dt(b.canopy, THREE.RGFormat); G.uCan.value = this.can;
    this.minmax();
    const src = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = []; for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) p.push(i, 0, j); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i; ix.push(a, a + Q + 1, a + 1, a + 1, a + Q + 1, a + Q + 2); }
    src.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); src.setIndex(ix); this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = src.index; this.geo.setAttribute('position', src.attributes.position);
    this.att = new THREE.InstancedBufferAttribute(new Float32Array(400 * 4), 4); this.att.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('iP', this.att);
    this.mat = mat(VS, FSH, { uGnd: { value: tex.ground }, uGndN: { value: tex.groundN }, uR0: this.uR0, uHole: this.holes, uWaterLine: G.uWaterY }); this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 5;
  }
  private minmax() { // per 32 m node, then pyramid
    let n = 64; let a = new Float32Array(n * n * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let lo = 1e9, hi = -1e9; for (let y = 0; y <= 32; y += 4) for (let x = 0; x <= 32; x += 4) { const v = this.t.h[Math.min(HN - 1, j * 32 + y) * HN + Math.min(HN - 1, i * 32 + x)]; if (v < lo) lo = v; if (v > hi) hi = v; } a[(j * n + i) * 2] = lo - 1.5; a[(j * n + i) * 2 + 1] = hi + 1.5; }
    this.mm.push(a); while (n > 2) { const m = n / 2, b = new Float32Array(m * m * 2); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let lo = 1e9, hi = -1e9; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((j * 2 + y) * n + i * 2 + x) * 2; lo = Math.min(lo, a[k]); hi = Math.max(hi, a[k + 1]); } b[(j * m + i) * 2] = lo; b[(j * m + i) * 2 + 1] = hi; } this.mm.push(b); a = b; n = m; }
  }
  update(cam: THREE.PerspectiveCamera) {
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.n = 0; const top = this.mm.length - 1, n = 64 >> top; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.node(top, i, j, cam.position);
    this.geo.instanceCount = this.n; this.att.clearUpdateRanges(); this.att.addUpdateRange(0, this.n * 4); this.att.needsUpdate = true;
    if (this.b.canRows) { const [a, c] = this.b.canRows; this.can.clearUpdateRanges(); if (c - a < 200) for (let j = a; j <= c; j++) this.can.addUpdateRange(j * BN * 2, BN * 2); this.can.needsUpdate = true; this.b.canRows = null; }
    if (this.b.dirtyRows && this.dynVer !== this.b.dynVersion) { const [a, c] = this.b.dirtyRows; this.dyn.clearUpdateRanges(); if (c - a < 200) for (let j = a; j <= c; j++) this.dyn.addUpdateRange(j * BN * 4, BN * 4); this.dyn.needsUpdate = true; this.b.dirtyRows = null; this.dynVer = this.b.dynVersion; }
  }
  private node(l: number, i: number, j: number, c: THREE.Vector3) {
    // below 32 m the squares go on halving near the eye, down to one corner every 50 cm, on High and Ultra every 25
    const s = 32 * 2 ** l, m = Math.max(l, 0), n = 64 >> m, x = -HALF + i * s, z = -HALF + j * s, k = ((l < 0 ? j >> -l : j) * n + (l < 0 ? i >> -l : i)) * 2, lo = this.mm[m][k], hi = this.mm[m][k + 1]; this.box.min.set(x, lo, z); this.box.max.set(x + s, hi, z + s); if (!this.frustum.intersectsBox(this.box)) return;
    if (l > (G.uPom.value > 9 ? -2 : G.uPom.value > 0 ? -1 : 0) && this.box.distanceToPoint(c) < this.uR0.value * Math.pow(2, l - 1)) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.node(l - 1, i * 2 + a, j * 2 + b, c); return; }
    if (this.n >= 400) return; const o = this.n++ * 4, A = this.att.array as Float32Array; A[o] = x; A[o + 1] = z; A[o + 2] = s; A[o + 3] = l;
  }
}
