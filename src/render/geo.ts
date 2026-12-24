import * as THREE from 'three';
/** Growing vertex buffers. `t` = (texture layer, flutter weight, ambient occlusion, extra). */
export class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; t: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, l = 0, f = 0, ao = 1, e = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.t.push(l, f, ao, e); return this.p.length / 3 - 1; }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); return g;
  }
  add(o: Geo, m?: THREE.Matrix4) {
    const b = this.count, q = new THREE.Vector3(), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    for (let k = 0; k < o.count; k++) { q.set(o.p[k * 3], o.p[k * 3 + 1], o.p[k * 3 + 2]); if (m) q.applyMatrix4(m); this.p.push(q.x, q.y, q.z); q.set(o.n[k * 3], o.n[k * 3 + 1], o.n[k * 3 + 2]); if (nm) q.applyMatrix3(nm).normalize(); this.n.push(q.x, q.y, q.z); }
    for (const v of o.u) this.u.push(v); for (const v of o.t) this.t.push(v); for (const k of o.i) this.i.push(k + b); return this;
  }
  /** Tube through points with radii. `us`: horizontal texture repeats, `vs`: metres per vertical repeat. */
  tube(pts: number[][], rad: number[], seg: number, layer: number, us = 1, vs = 2, flut: number[] | null = null, ao = 1, cap = false) {
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), ref = new THREE.Vector3(0, 0, 1); let vlen = 0; const base = this.count;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (Math.abs(T.dot(ref)) > 0.95) ref.set(1, 0, 0); A.crossVectors(ref, T).normalize(); B.crossVectors(T, A);
      if (k) vlen += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
      const next = rad[Math.min(rad.length - 1, k + 1)], tap = k < pts.length - 1 ? (rad[k] - next) / (Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1], pts[k + 1][2] - pts[k][2]) || 1) : 0;
      for (let s = 0; s <= seg; s++) { const q = s / seg * Math.PI * 2, c = Math.cos(q), d = Math.sin(q), nx = A.x * c + B.x * d + T.x * tap, ny = A.y * c + B.y * d + T.y * tap, nz = A.z * c + B.z * d + T.z * tap, l = Math.hypot(nx, ny, nz); this.v(pts[k][0] + (A.x * c + B.x * d) * rad[k], pts[k][1] + (A.y * c + B.y * d) * rad[k], pts[k][2] + (A.z * c + B.z * d) * rad[k], nx / l, ny / l, nz / l, s / seg * us, vlen / vs, layer, flut ? flut[k] : 0, ao); }
    }
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < seg; s++) { const a = base + k * (seg + 1) + s; this.i.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
    if (cap) for (const e of [0, pts.length - 1]) { const o = base + e * (seg + 1), T2 = e ? 1 : -1, a = pts[Math.max(0, e - 1)], b = pts[Math.min(pts.length - 1, e + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, n = [(b[0] - a[0]) / l * T2, (b[1] - a[1]) / l * T2, (b[2] - a[2]) / l * T2]; const c = this.v(pts[e][0], pts[e][1], pts[e][2], n[0], n[1], n[2], 0.5, 0.5, layer, 0, ao, 1); const ring: number[] = []; for (let s = 0; s <= seg; s++) ring.push(this.v(this.p[(o + s) * 3], this.p[(o + s) * 3 + 1], this.p[(o + s) * 3 + 2], n[0], n[1], n[2], 0.5 + 0.4 * Math.cos(s / seg * 6.283), 0.5 + 0.4 * Math.sin(s / seg * 6.283), layer, 0, ao, 1)); for (let s = 0; s < seg; s++) e ? this.i.push(c, ring[s], ring[s + 1]) : this.i.push(c, ring[s + 1], ring[s]); }
  }
  /** Axis-aligned box centred at c, optional rotation. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, layer = 0, m?: THREE.Matrix4, ao = 1, scale = 1, e = 0, grain = true) {
    const o = new Geo(); const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], h = [sx / 2, sy / 2, sz / 2];
    for (const f of F) { const ax = f[0] ? 0 : f[1] ? 1 : 2, a = (ax + 1) % 3, b = (ax + 2) % 3, s = f[ax], id: number[] = []; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0]; v[ax] = s * h[ax]; v[a] = p * h[a]; v[b] = q * h[b]; let uu = v[a], vv = v[b]; if (ax === 0) { uu = v[2]; vv = v[1]; } if (ax === 2) { uu = v[0]; vv = v[1]; } if (ax === 1) { uu = v[0]; vv = v[2]; } if (!grain) { /* plain mapping */ } else if (sx > sy * 2 && sx > sz * 2 && ax !== 0) { uu = ax === 1 ? v[2] : v[1]; vv = v[0]; } else if (sz > sy * 2 && sz > sx * 2 && ax !== 2) { uu = ax === 1 ? v[0] : v[1]; vv = v[2]; } id.push(o.v(v[0] + cx, v[1] + cy, v[2] + cz, f[0], f[1], f[2], uu * scale + 0.5, vv * scale + 0.5, layer, 0, ao, e)); } if (s > 0) o.quad(id[0], id[1], id[2], id[3]); else o.quad(id[3], id[2], id[1], id[0]); }
    this.add(o, m);
  }
}
