import * as THREE from 'three';
import { FS, VS_FS, rawMat } from './render/glsl';
import { makeTextures } from './render/textures';
const cv = document.createElement('canvas'); document.body.append(cv); const gl = new THREE.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true }); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setSize(1600, 1200);
const T = makeTextures(gl, 512); const f = new FS(rawMat(VS_FS, `precision highp float; precision highp sampler2DArray; varying vec2 vUv; uniform sampler2DArray uT; uniform float uN, uC; uniform vec2 uR; void main(){ vec2 q=vUv*uR; vec2 i=floor(q); float L=i.x+(uR.y-1.-i.y)*uR.x; if(L>=uN){ gl_FragColor=vec4(.2,0.,.2,1.); return; } vec4 t=texture(uT,vec3(fract(q)*uC,L)); vec3 bg=mod(floor(gl_FragCoord.x/12.)+floor(gl_FragCoord.y/12.),2.)>.5?vec3(.35):vec3(.45); gl_FragColor=vec4(mix(bg,t.rgb,uC>1.?1.:t.a),1.); }`, { uT: { value: null }, uN: { value: 8 }, uC: { value: 1 }, uR: { value: new THREE.Vector2(4, 2) } }));
(window as any).sheet = (k: string) => { const u = f.material.uniforms; u.uT.value = (T as any)[k]; u.uN.value = k[0] === 'g' ? 8 : 12; u.uC.value = k[0] === 'g' ? 2 : 1; u.uR.value.set(4, k[0] === 'g' ? 2 : 3); gl.setSize(1600, k[0] === 'g' ? 800 : 1200); f.render(gl, null); return cv.toDataURL('image/png'); };
(window as any).READY = true;
