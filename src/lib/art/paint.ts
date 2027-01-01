import { FIELDS, oilFlow, tileAt } from './fields';
import { blobs, clamp, grain, hash, sample, smooth, T1, T2 } from './noise';
import { RAMPS, type ArtColor, type Coat, type Edge, type Ramp, type Rgb } from './styles';

/** Plain pixel work, no canvas, so it runs in a worker. */

export interface TextLayer {
  /** How much of each pixel the letters cover, 0..255. */
  alpha: Uint8ClampedArray;
  /** Letter size in units of the 1080 square. */
  px: number;
  style: Coat;
  color: ArtColor;
  /** Blue around the letters, for colors that are too close to each other. */
  edge?: Edge;
  /** Least coverage inside the shape, for things with words on top of them. */
  solid?: number;
  /** Blurs the finished letters by this much, in units of the 1080 square. */
  soft?: number;
}

export interface PaintJob {
  /** Pixels per side. */
  size: number;
  /** How much of the 1080 square is shown, and from where. */
  span: number;
  offset: number;
  /** null leaves the background plain. */
  style: Coat;
  color: ArtColor;
  /** 1 is full texture. Lower is calmer. */
  strength: number;
  text?: TextLayer;
  /** Only the letters, on nothing, to lay over a photo. */
  cutout?: boolean;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Writes the shade for a tone (-2 shadow, -1 dark, 0 plain, 1 light) over a pixel. */
function shade(out: Float32Array, i: number, r: Ramp, tone: number, cover: number) {
  let a: Rgb = r.base;
  let b: Rgb = r.light;
  let t = tone;
  if (tone < -1) {
    a = r.dark;
    b = r.shadow;
    t = -1 - tone;
  } else if (tone < 0) {
    b = r.dark;
    t = -tone;
  }
  if (t > 1) t = 1;
  for (let j = 0; j < 3; j++) out[i + j] += (mix(a[j], b[j], t) - out[i + j]) * cover;
}

function blur(src: Float32Array, n: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const w = 1 / (2 * r + 1);
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    for (const [step, line] of [
      [1, n],
      [n, 1],
    ]) {
      const o = new Float32Array(a.length);
      for (let q = 0; q < n; q++) {
        const at = q * line;
        let sum = 0;
        for (let k = 0; k <= r && k < n; k++) sum += a[at + k * step];
        for (let k = 0; k < n; k++) {
          o[at + k * step] = sum * w;
          if (k + r + 1 < n) sum += a[at + (k + r + 1) * step];
          if (k - r >= 0) sum -= a[at + (k - r) * step];
        }
      }
      a = o;
    }
  }
  return a;
}

/** Oil is laid down stroke by stroke, then lit from the top left. Returns the tone of every pixel. */
function oilTones(job: PaintJob, stroke: number, mask: Float32Array | null): Float32Array {
  const n = job.size;
  const k = n / job.span;
  const tone = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  const step = stroke * k;
  const bristles = new Float32Array(11);
  for (let pass = 0; pass < 2; pass++) {
    const g = step * (pass ? 0.95 : 0.8);
    const cells = Math.ceil(n / g) + 1;
    for (let gy = -1; gy < cells; gy++) {
      for (let gx = -1; gx < cells; gx++) {
        const h = (s: number) => hash(gx + pass * 991, gy, s);
        const X = (gx + h(1)) * g;
        const Y = (gy + h(2)) * g;
        const cx = clamp(Math.round(X), 0, n - 1);
        const cy = clamp(Math.round(Y), 0, n - 1);
        if (mask && mask[cy * n + cx] < 0.5) continue;
        const ux = X / k + job.offset;
        const uy = Y / k + job.offset;
        const angle = (mask ? -0.5 + (blobs(ux, uy, 120) - 0.5) * 2.4 : oilFlow(ux, uy)) + (h(3) - 0.5) * 0.4;
        const t = (blobs(ux, uy, mask ? 70 : 170) - 0.5) * 2.3 + (h(4) - 0.5) * 1.1 + (h(8) > 0.95 ? 0.7 : 0);
        const len = step * (1.7 + h(5) * 1.3);
        const wide = step * (0.5 + h(6) * 0.28);
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const bx = Math.abs(c) * len + Math.abs(s) * wide;
        const by = Math.abs(s) * len + Math.abs(c) * wide;
        const seed = (h(7) * 999) | 0;
        for (let b = 0; b < 11; b++) bristles[b] = hash(b, seed);
        for (let y = Math.max(0, Math.ceil(Y - by)); y <= Math.min(n - 1, Y + by); y++) {
          // walk only the part of this row the slanted stroke really crosses
          const dy = y - Y;
          let from = X - bx;
          let to = X + bx;
          if (Math.abs(c) > 0.01) {
            const mid = X - (dy * s) / c;
            const half = len / Math.abs(c);
            from = Math.max(from, mid - half);
            to = Math.min(to, mid + half);
          }
          if (Math.abs(s) > 0.01) {
            const mid = X + (dy * c) / s;
            const half = wide / Math.abs(s);
            from = Math.max(from, mid - half);
            to = Math.min(to, mid + half);
          }
          for (let x = Math.max(0, Math.ceil(from)); x <= Math.min(n - 1, to); x++) {
            const i = y * n + x;
            if (mask && mask[i] < 0.02) continue;
            const v = (-(x - X) * s + (y - Y) * c) / wide;
            if (v < -1 || v > 1) continue;
            const u = ((x - X) * c + (y - Y) * s) / len;
            if (u < -1 || u > 1) continue;
            const hair = bristles[((v + 1) * 5) | 0];
            if (u > 0.5 && hair < (u - 0.5) * 2) continue;
            tone[i] = t + (hair - 0.5) * 0.35;
            height[i] = Math.sqrt(1 - v * v) * (0.5 + 0.4 * hair) + (Math.abs(v) > 0.7 ? 0.2 : 0) + (u > 0.7 ? 0.2 : 0);
          }
        }
      }
    }
  }
  const soft = blur(height, n, Math.max(1, k * 0.9));
  for (let y = 1; y < n - 1; y++) {
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x;
      const slope = (soft[i + 1] - soft[i - 1]) * 0.62 + (soft[i + n] - soft[i - n]) * 0.78;
      tone[i] += clamp(slope * 5.5 * k, -0.95, 0.95);
    }
  }
  return tone;
}

function paintBackground(job: PaintJob): Float32Array {
  const { size: n, span, offset, style, strength } = job;
  const ramp = RAMPS[job.color];
  const out = new Float32Array(n * n * 3);
  const oil = style === 'oil' ? oilTones(job, 21, null) : null;
  const field = style && style !== 'oil' ? FIELDS[style] : null;
  const f = span / n;
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++) {
      const t = oil ? oil[i] : field ? field(x * f + offset, y * f + offset) : 0;
      shade(out, i * 3, ramp, t * strength, 1);
    }
  }
  return out;
}

/** Everything that goes on the background before the letters: calm, shadow and outline. */
function paintAround(out: Float32Array, job: PaintJob, text: TextLayer, mask: Float32Array) {
  const { size: n, span } = job;
  const { px, style } = text;
  const k = n / span;
  const under = RAMPS[job.color].shadow;

  // quiet the background right behind the words so they stay easy to read
  const near = blur(mask, n, px * 0.22 * k);
  const plain = RAMPS[job.color].base;
  for (let i = 0; i < mask.length; i++) {
    const a = Math.min(0.55, near[i] * 1.3);
    if (a > 0.01) for (let j = 0; j < 3; j++) out[i * 3 + j] += (plain[j] - out[i * 3 + j]) * a;
  }

  // styles with body to them cast a shadow
  const raised = style === 'paper' || style === 'thread' || style === 'oil' || style === 'mosaic';
  const drop = blur(mask, n, px * (raised ? 0.028 : 0.05) * k);
  const sx = Math.round(px * 0.022 * k);
  const sy = Math.round(px * 0.04 * k);
  for (let y = sy; y < n; y++) {
    for (let x = sx; x < n; x++) {
      const a = drop[(y - sy) * n + x - sx] * (raised ? 0.6 : 0.22);
      if (a > 0.01) for (let j = 0; j < 3; j++) out[(y * n + x) * 3 + j] += (under[j] - out[(y * n + x) * 3 + j]) * a;
    }
  }
  if (text.edge === 'soft') {
    const wide = blur(mask, n, px * 0.075 * k);
    const tight = blur(mask, n, px * 0.022 * k);
    const blue = RAMPS.blue.base;
    const down = Math.round(px * 0.025 * k);
    for (let i = down * n; i < mask.length; i++) {
      const a = Math.min(0.62, wide[i - down * n] * 0.9 + tight[i - down * n] * 0.5);
      if (a > 0.004) for (let j = 0; j < 3; j++) out[i * 3 + j] += (blue[j] - out[i * 3 + j]) * a;
    }
  } else if (text.edge === 'line') {
    const wide = blur(mask, n, px * 0.03 * k);
    const blue = RAMPS.blue.dark;
    for (let i = 0; i < mask.length; i++) {
      const a = smooth(0.03, 0.12, wide[i]);
      if (a > 0) for (let j = 0; j < 3; j++) out[i * 3 + j] += (blue[j] - out[i * 3 + j]) * a;
    }
  }
}

/** Blurs painted letters, color and coverage together, and lays them over the picture. */
function layLetters(out: Float32Array, rgb: Float32Array, cover: Float32Array, n: number, sigma: number) {
  const r = Math.max(1, Math.ceil(sigma * 2.5));
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((a, b) => a + b);
  // only the box around the words needs work
  let x0 = n;
  let x1 = -1;
  let y0 = n;
  let y1 = -1;
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++) {
      if (!cover[i]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  if (x1 < 0) return;
  x0 = Math.max(0, x0 - r);
  y0 = Math.max(0, y0 - r);
  x1 = Math.min(n - 1, x1 + r);
  y1 = Math.min(n - 1, y1 + r);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  let a = new Float32Array(w * h * 4);
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const i = (y + y0) * n + x + x0;
      for (let j = 0; j < 3; j++) a[o + j] = rgb[i * 3 + j] * cover[i];
      a[o + 3] = cover[i];
    }
  }
  for (const down of [false, true]) {
    const b = new Float32Array(a.length);
    const step = (down ? w : 1) * 4;
    for (let y = 0, o = 0; y < h; y++) {
      for (let x = 0; x < w; x++, o += 4) {
        const at = down ? y : x;
        const end = down ? h : w;
        for (let d = Math.max(-r, -at); d <= r && at + d < end; d++) {
          const f = kernel[d + r] / total;
          const q = o + d * step;
          b[o] += a[q] * f;
          b[o + 1] += a[q + 1] * f;
          b[o + 2] += a[q + 2] * f;
          b[o + 3] += a[q + 3] * f;
        }
      }
    }
    a = b;
  }
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const i = ((y + y0) * n + x + x0) * 3;
      for (let j = 0; j < 3; j++) out[i + j] = out[i + j] * (1 - a[o + 3]) + a[o + j];
    }
  }
}

function paintText(out: Float32Array, job: PaintJob, text: TextLayer, cover?: Float32Array) {
  const { size: n, span, offset } = job;
  const { px, style } = text;
  const k = n / span; // pixels per unit
  const ramp = RAMPS[text.color];
  const mask = new Float32Array(n * n);
  for (let i = 0; i < mask.length; i++) mask[i] = text.alpha[i] / 255;

  const at = (x: number, y: number) => {
    const a = Math.round(x);
    const b = Math.round(y);
    return a < 0 || b < 0 || a >= n || b >= n ? 0 : mask[b * n + a];
  };

  if (!cover) paintAround(out, job, text, mask);
  if (!cover && text.soft) {
    const rgb = new Float32Array(n * n * 3);
    const letters = new Float32Array(n * n);
    paintText(rgb, job, text, letters);
    return layLetters(out, rgb, letters, n, text.soft * k);
  }

  const inside = blur(mask, n, px * 0.03 * k);
  const oil = style === 'oil' ? oilTones(job, Math.max(4, px * 0.075), mask) : null;
  const bevel = Math.max(1, Math.round(px * 0.012 * k));
  const reach = Math.ceil(px * 0.05 * k) + 1;
  const near0 = blur(mask, n, reach / 2);

  for (let py = 0, i = 0; py < n; py++) {
    for (let qx = 0; qx < n; qx++, i++) {
      if (near0[i] < 0.002) continue;
      const x = qx / k + offset;
      const y = py / k + offset;
      let m = mask[i];
      let t = 0;
      switch (style) {
        case 'paper': {
          m = at(qx + (blobs(x, y, 60) - 0.5) * px * 0.03 * k, py + (blobs(x, y, 60, T2) - 0.5) * px * 0.03 * k);
          t = (sample(T1, x * 2.2, y * 9) - 0.5) * 0.35 - 0.12;
          t += (m - at(qx - bevel, py - bevel)) * 0.8 - (m - at(qx + bevel, py + bevel)) * 0.75;
          t -= smooth(0.42, 0.62, blobs(x + y * 0.5, y * 0.3, px * 1.1, T2)) * 0.3;
          break;
        }
        case 'lino': {
          const w = px * 0.045 * k;
          m = smooth(0.35, 0.65, at(qx + (blobs(x, y, px * 0.16) - 0.5) * w, py + (blobs(x, y, px * 0.16, T2) - 0.5) * w));
          const nick = sample(T1, x * 1.3, (y * 330) / px) * 0.45 + sample(T2, x * 3.1, (y * 520) / px) * 0.55;
          m *= 1 - smooth(0.7, 0.76, nick) * 0.55;
          m *= smooth(0.95, 0.88, grain(x * 1.2, y * 1.2));
          break;
        }
        case 'thread': {
          const sp = Math.max(2.9, px * 0.036);
          const v = x * 0.423 + y * 0.906 + (blobs(x, y, 40) - 0.5) * 2;
          const u = x * 0.906 - y * 0.423;
          const row = Math.floor(v / sp);
          const s = v / sp - row - 0.5;
          const slip = (hash(row, 3) - 0.5) * px * 0.035;
          m = smooth(0.35, 0.6, at(qx + slip * 0.906 * k, py - slip * 0.423 * k));
          const l = u / (px * 0.34) + hash(row, 5) * 1;
          const e = l - Math.floor(l);
          t = 0.55 - (1 - Math.sqrt(Math.max(0, 1 - 3.6 * s * s))) * 1.7;
          t += Math.sin((x * 0.9 + s * 9) * 0.75) * 0.08 - smooth(0.05, 0, Math.min(e, 1 - e)) * 0.7;
          t -= smooth(0.95, 0.55, inside[i]) * 0.35;
          break;
        }
        case 'oil':
          m = smooth(0.15, 0.6, m);
          t = oil![i] * 0.75 + 0.1;
          break;
        case 'brush': {
          const hair = sample(T1, x * 0.12, (y * 420) / px) * 0.5 + sample(T2, x * 0.2, (y * 700) / px) * 0.5;
          const dry = 0.18 + blobs(x, y, px * 1.8, T2) * 0.24;
          m = smooth(0.3, 0.6, at(qx + (hair - 0.5) * px * 0.09 * k, py));
          m *= 0.5 + 0.5 * smooth(dry - 0.06, dry + 0.06, hair + (grain(x, y) - 0.5) * 0.1);
          t = (hair - 0.45) * 0.8;
          break;
        }
        case 'mosaic': {
          const { gap, id, du, dv } = tileAt(x, y, Math.max(6, px * 0.105), 0.1);
          const set = smooth(0.5, 1.2, gap * Math.min(1.4, 80 / px) + 0.15) * smooth(0.5, 0.75, inside[i] + 0.1);
          m = smooth(0.3, 0.6, m);
          t = set < 0.5 ? -1.5 : (id - 0.5) * 1.3 - (du + dv) * 0.5 + 0.1;
          break;
        }
        case 'chalk': {
          const w = px * 0.03 * k;
          m = at(qx + (blobs(x, y, 18) - 0.5) * w, py + (blobs(x, y, 18, T2) - 0.5) * w);
          const v = x * 0.6 + y * 0.8 + (blobs(x, y, 60) - 0.5) * 14;
          const hatch = 0.5 + 0.5 * Math.sin((v * Math.PI * 2) / Math.max(5, px * 0.06));
          const rim = smooth(1, 0.75, inside[i]);
          m *= 0.1 + 0.9 * smooth(0.36, 0.56, grain(x * 1.15, y * 1.15) * 0.62 + hatch * 0.3 + rim * 0.3);
          t = 0.15;
          break;
        }
        case 'water': {
          const w = px * 0.03 * k;
          m = smooth(0.3, 0.7, at(qx + (blobs(x, y, 24) - 0.5) * w, py + (blobs(x, y, 24, T2) - 0.5) * w));
          const pool = blobs(x, y, px * 0.9) * 0.65 + blobs(x, y, px * 0.3, T2) * 0.35;
          const rim = smooth(0.98, 0.6, inside[i]);
          m *= 0.8 + 0.2 * clamp(pool + rim);
          t = 0.55 - pool * 1.3 - rim * 0.45 + (grain(x, y) - 0.5) * 0.3;
          break;
        }
        case 'halftone': {
          const c = Math.max(3.7, px * 0.062);
          const u = (x + y) / (c * 1.414);
          const v = (x - y) / (c * 1.414);
          const a = Math.round(u);
          const b = Math.round(v);
          const cx = ((a + b) * c * 1.414) / 2;
          const cy = ((a - b) * c * 1.414) / 2;
          const tone = 0.24 + 0.76 * smooth(0.32, 0.66, blobs(cx, cy, px * 1.5));
          const r = 0.8 * Math.sqrt(tone);
          const e = 0.7 / (c * k);
          const dot = smooth(r + e, r - e, Math.hypot(u - a, v - b));
          const rim = smooth(0.97, 0.86, inside[i]);
          m *= Math.max(dot, rim);
          break;
        }
        case 'engrave': {
          const f = (y + Math.sin(x * 0.02) * px * 0.03) / Math.max(3.6, px * 0.05);
          const s = Math.abs(f - Math.floor(f) - 0.5);
          const w = 0.26 + 0.24 * smooth(0.3, 0.65, blobs(x, y, px * 0.7));
          const e = 0.8 / (Math.max(3.6, px * 0.05) * k);
          m *= Math.max(smooth(w + e, w - e, s), smooth(0.93, 0.82, inside[i]));
          t = 0.2;
          break;
        }
      }
      if (text.solid) m = Math.max(m, mask[i] * text.solid);
      if (m <= 0.004) continue;
      if (cover) cover[i] = Math.min(1, m);
      shade(out, i * 3, ramp, t, cover ? 1 : Math.min(1, m));
    }
  }
}

function paintCutout(job: PaintJob): Uint8ClampedArray<ArrayBuffer> {
  const n = job.size;
  const out = new Float32Array(n * n * 3);
  const cover = new Float32Array(n * n);
  if (job.text) paintText(out, job, job.text, cover);
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < cover.length; i++) {
    for (let j = 0; j < 3; j++) rgba[i * 4 + j] = out[i * 3 + j];
    rgba[i * 4 + 3] = cover[i] * 255;
  }
  return rgba;
}

// typing repaints the words many times over the same background, so keep the last few
const kept = new Map<string, Float32Array>();

export function paint(job: PaintJob): Uint8ClampedArray<ArrayBuffer> {
  if (job.cutout) return paintCutout(job);
  const key = [job.style, job.color, job.size, job.span, job.strength].join();
  let bg = kept.get(key);
  if (!bg) {
    bg = paintBackground(job);
    // full-size ones are too heavy to hold on to
    if (job.size > 300 && job.size <= 1200) {
      if (kept.size >= 2) kept.delete(kept.keys().next().value!);
      kept.set(key, bg);
    }
  }
  const out = job.text ? bg.slice() : bg;
  if (job.text) paintText(out, job, job.text);
  const rgba = new Uint8ClampedArray(job.size * job.size * 4);
  for (let i = 0, j = 0; i < out.length; i += 3, j += 4) {
    rgba[j] = out[i];
    rgba[j + 1] = out[i + 1];
    rgba[j + 2] = out[i + 2];
    rgba[j + 3] = 255;
  }
  return rgba;
}
