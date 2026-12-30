/** Tileable noise the painter is built on. Seeded, so the same choices always paint the same picture. */

const N = 512;

function tile(cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(N * N);
  let s = seed;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  let amp = 1;
  for (let q = 0; q < octaves; q++) {
    const c = cells << q;
    const g = Float32Array.from({ length: c * c }, rnd);
    for (let y = 0; y < N; y++) {
      let v = (y / N) * c;
      const b = v | 0;
      v -= b;
      v = v * v * (3 - 2 * v);
      const B = (b + 1) % c;
      for (let x = 0; x < N; x++) {
        let u = (x / N) * c;
        const a = u | 0;
        u -= a;
        u = u * u * (3 - 2 * u);
        const A = (a + 1) % c;
        out[y * N + x] +=
          amp *
          ((g[b * c + a] * (1 - u) + g[b * c + A] * u) * (1 - v) + (g[B * c + a] * (1 - u) + g[B * c + A] * u) * v);
      }
    }
    amp *= 0.5;
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of out) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

export const T1 = tile(8, 5, 11);
export const T2 = tile(8, 5, 99);
const TG = tile(128, 2, 5);

/** Reads a tile at any position, smoothed and wrapped. */
export function sample(t: Float32Array, u: number, v: number): number {
  const fu = Math.floor(u);
  const fv = Math.floor(v);
  const x = u - fu;
  const y = v - fv;
  const a = fu & 511;
  const b = (fv & 511) << 9;
  const A = (a + 1) & 511;
  const B = (b + 512) & 262143;
  return (t[b + a] * (1 - x) + t[b + A] * x) * (1 - y) + (t[B + a] * (1 - x) + t[B + A] * x) * y;
}

/** Soft blobs about `size` units wide, 0..1. */
export const blobs = (x: number, y: number, size: number, t = T1) => sample(t, (x / size) * 64, (y / size) * 64);
/** Fine grain about one unit wide, 0..1. */
export const grain = (x: number, y: number) => sample(TG, x * 4, y * 4);

/** A steady random number for a pair of whole numbers, 0..1. */
export function hash(a: number, b: number, s = 1): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
