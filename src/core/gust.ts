/** One gust field for leaves, grass, smoke, scent and sound. Mirrors `gust()` in render/glsl.ts. */
export function gust(x: number, z: number, dx: number, dz: number, t: number): number {
  const a = (x * dx + z * dz) * 0.021 - t * 0.62, b = (-x * dz + z * dx) * 0.013;
  return 0.55 + 0.29 * Math.sin(a + 1.3 * Math.sin(b * 1.7 + t * 0.11)) + 0.17 * Math.sin(a * 2.7 + b * 3.1 + 1.7 * Math.sin(t * 0.23));
}
