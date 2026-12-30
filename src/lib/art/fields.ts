import { blobs, clamp, grain, hash, sample, smooth, T1, T2 } from './noise';
import type { ArtStyle } from './styles';

/**
 * One texture per art style. Each answers "how light is the paint here?": 0 is the plain
 * color, 1 its light shade, -1 its dark shade, -2 its shadow. Positions are on a 1080 square.
 */
export type Field = (x: number, y: number) => number;

const TAU = Math.PI * 2;

/** Hand-set tiles: distance to the nearest gap, a random number per tile, and where we are in it. */
export function tileAt(x: number, y: number, size: number, angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const u = (x * c + y * s) / size;
  const v = (-x * s + y * c) / size;
  const a = Math.floor(u);
  const b = Math.floor(v);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  let du = 0;
  let dv = 0;
  for (let j = -1; j < 2; j++) {
    for (let i = -1; i < 2; i++) {
      const p = a + i;
      const q = b + j;
      const X = p + 0.5 + (hash(p, q, 3) - 0.5) * 0.34 - u;
      const Y = q + 0.5 + (hash(p, q, 7) - 0.5) * 0.34 - v;
      const ax = Math.abs(X);
      const ay = Math.abs(Y);
      const d = Math.sqrt(X * X + Y * Y) * 0.35 + Math.max(ax, ay) * 0.65;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash(p, q, 11);
        du = -X;
        dv = -Y;
      } else if (d < d2) d2 = d;
    }
  }
  return { gap: (d2 - d1) * size, id, du, dv };
}

const RINGS = [330, 430, 535, 645, 760];
const ringAt = (k: number, a: number) =>
  RINGS[k] * (1 + 0.09 * Math.sin(a * 3 + k * 1.4 + 0.4) + 0.05 * Math.sin(a * 5 + k * 2.9));

export const FIELDS: Record<Exclude<ArtStyle, 'oil'>, Field> = {
  // sheets stacked up, each with a window cut through it
  paper(x, y) {
    const dx = (x - 540) / 0.95;
    const dy = (y - 540) / 1.05;
    const a = Math.atan2(dy, dx);
    const r = Math.hypot(dx, dy);
    let k = 0;
    while (k < RINGS.length && ringAt(k, a) < r) k++;
    let t = -0.75 + k * 0.34 + (sample(T1, x * 2.2, y * 9) - 0.5) * 0.22 + (grain(x, y) - 0.5) * 0.22;
    if (k < RINGS.length) t -= 1.25 * Math.exp(-(ringAt(k, a) - r) / 15) * (0.55 + 0.45 * Math.cos(a + 2.35));
    if (k > 0 && r - ringAt(k - 1, a) < 2.4) t += 0.45;
    return t;
  },
  // carved lines rippling out from the middle
  lino(x, y) {
    const dx = x - 540;
    const dy = y - 540;
    const r = Math.hypot(dx, dy) || 1;
    const w = r + (blobs(x, y, 150) - 0.5) * 90 + (blobs(x, y, 34, T2) - 0.5) * 9;
    const k = Math.floor(w / 19);
    const s = Math.abs(w / 19 - k - 0.5);
    const cut = 0.33 * smooth(0.34, 0.62, sample(T1, (dx / r) * 95 + k * 53, (dy / r) * 95 + k * 31));
    const on = smooth(cut + 0.05, cut - 0.05, s);
    return -0.4 + on * 1.25 - smooth(0.82, 0.88, grain(x * 1.2, y * 1.2)) * 0.5;
  },
  // rows of stitches in a wave
  thread(x, y) {
    const sp = 8.4;
    const f = y + Math.sin(x * 0.0075 + 0.6) * 42 + Math.sin(x * 0.017 + y * 0.004) * 13;
    const k = Math.floor(f / sp);
    const s = f / sp - k - 0.5;
    const t = x / 64 + hash(k, 3, 5);
    const g = Math.floor(t);
    const e = t - g;
    const end = Math.min(1, Math.min(e, 1 - e) * 12.8);
    const round = Math.sqrt(Math.max(0, 1 - 3.5 * s * s));
    const twist = Math.sin((x * 0.8 + s * 9) * 0.8);
    const band = blobs(x * 0.5, f, 170) + (hash(k, g, 8) - 0.5) * 0.28;
    return (band - 0.42) * 1.7 - (1 - round) * 1.1 - (1 - end) * 0.55 + twist * 0.08;
  },
  // wide strokes that run dry
  brush(x, y) {
    let t = -0.15;
    for (let q = 0; q < 9; q++) {
      const v = (y - (q * 132 - 10 + (hash(q, 1) - 0.5) * 24) + (x - 540) * 0.09 - Math.sin(x * 0.005 + q) * 9) / 86;
      if (v < -1 || v > 1) continue;
      const X = q % 2 ? 1080 - x : x;
      const hair = sample(T1, v * 85 + q * 77, X * 0.055);
      const fine = sample(T2, v * 230 + q * 77, X * 0.09);
      const dry = 0.12 + 0.5 * smooth(150, 1080, X) + 0.25 * smooth(0.7, 1, Math.abs(v));
      const cover = smooth(dry - 0.12, dry + 0.08, (hair + fine) * 0.5 + 0.1);
      const tone = hash(q, 5) * 1.3 - 0.75 + clamp((fine - 0.5) * 2.2) * 0.9;
      t += (tone - t) * cover * 0.95;
    }
    return t + (grain(x, y) - 0.5) * 0.12;
  },
  mosaic(x, y) {
    const X = x + (blobs(x, y, 90) - 0.5) * 34;
    const Y = y + (blobs(x, y, 90, T2) - 0.5) * 34;
    const { gap, id, du, dv } = tileAt(X, Y, 38, 0.14);
    if (gap < 0.9) return -1.7;
    return (id - 0.5) * 1.5 + (blobs(x, y, 200, T2) - 0.5) * 0.9 - (du + dv) * 0.45 - smooth(2.4, 0.9, gap) * 0.9;
  },
  chalk(x, y) {
    const u = x * 0.814 - y * 0.581;
    const v = x * 0.581 + y * 0.814 + (blobs(x, y, 120) - 0.5) * 44;
    const k = Math.floor(v / 25);
    const s = Math.abs(v / 25 - k - 0.5);
    const g = grain(x, y);
    const on = smooth(0.46, 0.3, s) * smooth(0.3, 0.62, g * 0.6 + sample(T1, u * 0.9 + k * 61, v * 2.4) * 0.62);
    return -0.45 + on * (0.45 + blobs(x * 0.7, y, 230, T2) * 0.9) + (g - 0.5) * 0.15;
  },
  // pools of paint with darker tide lines where they dried
  water(x, y) {
    let t = 0.35;
    for (let q = 0; q < 3; q++) {
      const n = blobs(x + q * 311, y + q * 173, 420 - q * 90, q % 2 ? T2 : T1) + (blobs(x, y, 40) - 0.5) * 0.05;
      const d = n - (0.46 + q * 0.05);
      if (d > 0) t -= 0.36 + 0.55 * Math.exp(-d * 60);
    }
    return t + (blobs(x, y, 130, T2) - 0.5) * 0.7 + (grain(x, y) - 0.5) * 0.3;
  },
  halftone(x, y) {
    const c = 19;
    const C = 0.966;
    const S = 0.257;
    const u = (x * C + y * S) / c;
    const v = (-x * S + y * C) / c;
    const a = Math.round(u);
    const b = Math.round(v);
    const X = (a * C - b * S) * c;
    const Y = (a * S + b * C) * c;
    const ink = clamp(smooth(190, 760, Math.hypot(X - 540, Y - 540)) * 0.95 + (blobs(X, Y, 230) - 0.5) * 0.4);
    const r = 0.62 * Math.sqrt(ink);
    return -0.35 + (ink > 0.01 ? smooth(r + 0.05, r - 0.05, Math.hypot(u - a, v - b)) * 1.25 : 0);
  },
  // fine lines, thick and thin, like a banknote
  engrave(x, y) {
    const f = (y + Math.sin(x * 0.009 + 1) * 26 + (blobs(x, y, 260) - 0.5) * 150) / 10.5;
    const s = Math.abs(f - Math.floor(f) - 0.5);
    const w = 0.1 + 0.3 * smooth(0.25, 0.8, blobs(x, y, 210, T2)) + (blobs(x, y, 14) - 0.5) * 0.05;
    return -0.55 + smooth(w + 0.07, w - 0.07, s) * 1.35;
  },
};

/** Which way the oil strokes run: around the middle, then loose waves toward the edges. */
export function oilFlow(x: number, y: number): number {
  const around = Math.atan2(y - 540, x - 540) + Math.PI / 2;
  const waves = Math.sin(x * 0.0062 + 1) * 0.9 + Math.sin(y * 0.008) * 0.7;
  const k = smooth(620, 300, Math.hypot(x - 540, y - 540));
  // blend as directions, since a stroke at 0 and one at 180 degrees look the same
  const sx = Math.cos(2 * around) * k + Math.cos(2 * waves) * (1 - k);
  const sy = Math.sin(2 * around) * k + Math.sin(2 * waves) * (1 - k);
  return (Math.atan2(sy, sx) / 2 + TAU) % TAU;
}
