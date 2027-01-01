import { paintLetters } from './art/client';
import type { ArtStyle } from './art/styles';
import { loadArtFont } from './art/text';
import { drawWatermark } from './art/watermark';
import fontUrl from '../assets/LiberationSerif-Regular.ttf';

/**
 * The "yellow text" look:
 *  - 1:1 crop of the photo
 *  - Times New Roman style serif (Liberation Serif, metric-compatible), squeezed to 86% width
 *  - yellow (#FFD600), slightly soft
 *  - a big, diffuse dark shadow plus a tight one for separation
 *  - a light JPEG "crunch" on export
 * All sizes are written for a 900px square and scaled by k = size / 900.
 */

export type FixedPlacement = 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type Placement = 'auto' | FixedPlacement;
export const FIXED_PLACEMENTS: FixedPlacement[] = [
  'center',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
];

const FAMILY = 'IsayYellowSerif';
const CONDENSE = 0.86;
const YELLOW = '#FFD600';
const SHADOW = 'rgb(15,15,25)';
const JPEG_QUALITY = 0.72;
/** Blur on the letters. */
const SOFT = 1.4;
const MAX_LINES = 3;

let fontPromise: Promise<void> | null = null;

/** Loads the bundled serif once. Falls back to the system Times New Roman if it fails. */
export function loadFont(): Promise<void> {
  if (!fontPromise) {
    const face = new FontFace(FAMILY, `url(${fontUrl})`);
    fontPromise = face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded);
      })
      .catch(() => undefined);
  }
  return fontPromise;
}

const fontStack = (px: number) => `${px}px ${FAMILY}, "Times New Roman", Times, serif`;

export interface RenderInput {
  bitmap: ImageBitmap;
  text: string;
  placement: Placement;
  /** 0..1 — where the square sits along the photo's long side. */
  cropPos: number;
  /** Export at least 1080×1080. */
  hd: boolean;
  /** With placement "auto": 0 = best spot, 1 = next best, and so on. */
  shuffle: number;
  /** Signs the picture at the bottom. */
  watermark: boolean;
  /** Copying keeps every pixel: a PNG without the JPEG crunch. */
  lossless?: boolean;
  /** What the letters are made of. null is the plain yellow. */
  texture: ArtStyle | null;
}

export interface RenderOutput {
  blob: Blob;
  placement: FixedPlacement;
  size: number;
}

interface Layout {
  lines: string[];
  widths: number[];
  px: number;
  lineH: number;
  ascent: number;
  blockW: number;
  blockH: number;
}

interface Origin {
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
}

const measure = (ctx: CanvasRenderingContext2D, t: string) => ctx.measureText(t).width * CONDENSE;

function wrapWords(ctx: CanvasRenderingContext2D, words: string[], maxW: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (!cur || measure(ctx, next) <= maxW) cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Same number of lines, but cut where the widest line is as short as possible. */
function balance(ctx: CanvasRenderingContext2D, words: string[], n: number): string[] {
  let best: string[] = [];
  let bestW = Infinity;
  const walk = (start: number, left: number, acc: string[]) => {
    if (left === 1) {
      const all = [...acc, words.slice(start).join(' ')];
      const widest = Math.max(...all.map((l) => measure(ctx, l)));
      if (widest < bestW) {
        bestW = widest;
        best = all;
      }
      return;
    }
    for (let i = start + 1; i <= words.length - left + 1; i++) {
      walk(i, left - 1, [...acc, words.slice(start, i).join(' ')]);
    }
  };
  walk(0, n, []);
  return best;
}

function layout(ctx: CanvasRenderingContext2D, text: string, S: number): Layout {
  const k = S / 900;
  const maxW = S - 2 * S * 0.08;
  // Enter in the caption box = a line break you chose yourself.
  const paras = text
    .split('\n')
    .map((p) => p.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  const manual = paras.length > 1;

  let px = Math.round(66 * k);
  const minPx = Math.round(44 * k);
  const step = Math.max(1, Math.round(2 * k));
  let lines: string[] = [];
  for (;;) {
    ctx.font = fontStack(px);
    lines = paras.flatMap((p) => wrapWords(ctx, p.split(' '), maxW));
    if (lines.length <= MAX_LINES || px <= minPx) break;
    px = Math.max(minPx, px - step);
  }
  if (!manual && lines.length > 1) lines = balance(ctx, paras[0].split(' '), lines.length);

  const m = ctx.measureText('Hgy');
  const ascent = m.actualBoundingBoxAscent;
  const descent = m.actualBoundingBoxDescent;
  const lineH = px * 1.16;
  const widths = lines.map((l) => measure(ctx, l));
  return {
    lines,
    widths,
    px,
    lineH,
    ascent,
    blockW: Math.max(...widths),
    blockH: ascent + lineH * (lines.length - 1) + descent,
  };
}

function originFor(p: FixedPlacement, S: number, L: Layout): Origin {
  const margin = S * 0.08;
  if (p === 'center') return { x: (S - L.blockW) / 2, y: (S - L.blockH) / 2, align: 'center' };
  const y = p.startsWith('top') ? S * 0.09 : S * 0.88 - L.blockH;
  return p.endsWith('right')
    ? { x: S - margin - L.blockW, y, align: 'right' }
    : { x: margin, y, align: 'left' };
}

/** Ranks spots by how readable yellow text would be there: darker and calmer is better. */
function rankPlacements(base: HTMLCanvasElement, S: number, L: Layout): FixedPlacement[] {
  const N = 96;
  const small = makeCanvas(N);
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(base, 0, 0, N, N);
  const { data } = sctx.getImageData(0, 0, N, N);
  const f = N / S;
  const pad = S * 0.03;

  const score = (p: FixedPlacement) => {
    const o = originFor(p, S, L);
    const x0 = Math.max(0, Math.floor((o.x - pad) * f));
    const y0 = Math.max(0, Math.floor((o.y - pad) * f));
    const x1 = Math.min(N, Math.ceil((o.x + L.blockW + pad) * f));
    const y1 = Math.min(N, Math.ceil((o.y + L.blockH + pad) * f));
    let sum = 0;
    let sq = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * N + x) * 4;
        const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        sum += lum;
        sq += lum * lum;
        n++;
      }
    }
    if (!n) return Infinity;
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sq / n - mean * mean));
    return mean + 0.6 * std;
  };

  const ranked = FIXED_PLACEMENTS.map((p) => ({ p, s: score(p) })).sort((a, b) => a.s - b.s);
  free(small);
  return ranked.map((r) => r.p);
}

function drawText(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  o: Origin,
  color: string,
  dx = 0,
  dy = 0,
  strokeW = 0,
) {
  ctx.save();
  ctx.font = fontStack(L.px);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineWidth = strokeW;
  ctx.textBaseline = 'alphabetic';
  L.lines.forEach((line, i) => {
    const w = L.widths[i];
    const lx =
      o.align === 'left' ? o.x : o.align === 'right' ? o.x + L.blockW - w : o.x + (L.blockW - w) / 2;
    const by = o.y + L.ascent + i * L.lineH;
    ctx.setTransform(CONDENSE, 0, 0, 1, lx + dx, by + dy);
    if (strokeW > 0) ctx.strokeText(line, 0, 0);
    ctx.fillText(line, 0, 0);
  });
  ctx.restore();
}

/** Asks the prototype, because setting a filter on a context always seems to work. */
const canFilter = () => 'filter' in CanvasRenderingContext2D.prototype;

/** Draws a layer of many colours blurred. Without canvas filters it adds up shifted copies, across and then down. */
function softenInto(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, sigma: number) {
  if (canFilter()) return blurInto(ctx, src, sigma, '');
  const steps = [-3, -2, -1, 0, 1, 2, 3].map((n) => n * 0.8);
  const weights = steps.map((d) => Math.exp((-d * d) / 2));
  const total = weights.reduce((a, b) => a + b);
  const pass = (from: HTMLCanvasElement, dx: number, dy: number) => {
    const to = makeCanvas(src.width);
    const tctx = to.getContext('2d')!;
    tctx.globalCompositeOperation = 'lighter';
    steps.forEach((d, i) => {
      tctx.globalAlpha = weights[i] / total;
      tctx.drawImage(from, d * dx, d * dy);
    });
    return to;
  };
  const across = pass(src, sigma, 0);
  const both = pass(across, 0, sigma);
  ctx.drawImage(both, 0, 0);
  free(across, both);
}

/** Draws a single-colour layer blurred. Uses canvas filters, or a shadow trick on older Safari. */
function blurInto(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  sigma: number,
  color: string,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (canFilter()) {
    ctx.filter = `blur(${sigma}px)`;
    ctx.drawImage(src, 0, 0);
  } else {
    const off = src.width + 64;
    ctx.shadowColor = color;
    ctx.shadowBlur = sigma * 2;
    ctx.shadowOffsetX = off;
    ctx.drawImage(src, -off, 0);
  }
  ctx.restore();
}

function makeCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

/** Releases a canvas's pixel memory right away. */
function free(...cs: HTMLCanvasElement[]) {
  for (const c of cs) {
    c.width = 0;
    c.height = 0;
  }
}

/**
 * Draws the words in a texture. They are drawn in white and again in black: what changes is
 * lettering, and what doesn't is emoji, which keep their own colors.
 */
async function drawTextured(ctx: CanvasRenderingContext2D, S: number, L: Layout, o: Origin, style: ArtStyle) {
  const pad = L.px * 0.4;
  const side = Math.max(L.blockW, L.blockH) + pad * 2;
  const left = o.x - pad;
  const top = o.y - pad;
  const size = Math.max(1, Math.round(Math.min(side, (side / S) * 1080)));
  const read = (color: string) => {
    const c = makeCanvas(size);
    const cx = c.getContext('2d', { willReadFrequently: true })!;
    // drawText sets its own transform, so the layout is scaled instead
    const z = size / side;
    const small: Layout = {
      ...L,
      widths: L.widths.map((w) => w * z),
      px: L.px * z,
      lineH: L.lineH * z,
      ascent: L.ascent * z,
      blockW: L.blockW * z,
      blockH: L.blockH * z,
    };
    drawText(cx, small, { ...o, x: pad * z, y: pad * z }, color);
    const image = cx.getImageData(0, 0, size, size);
    free(c);
    return image;
  };
  const white = read('#fff');
  const black = read('#000');
  const alpha = new Uint8ClampedArray(size * size);
  let emoji = false;
  for (let i = 0; i < alpha.length; i++) {
    const a = black.data[i * 4 + 3];
    if (!a) continue;
    const part = (white.data[i * 4 + 1] - black.data[i * 4 + 1]) / 255;
    alpha[i] = a * part;
    black.data[i * 4 + 3] = a - alpha[i];
    if (part < 0.5) emoji = true;
  }
  const sheet = makeCanvas(size);
  const put = (image: ImageData) => {
    sheet.getContext('2d')!.putImageData(image, 0, 0);
    ctx.drawImage(sheet, left, top, side, side);
  };
  put(await paintLetters(alpha, size, (side / S) * 1080, (L.px / S) * 1080, style));
  if (emoji) put(black);
  free(sheet);
}

export async function renderCaption(input: RenderInput): Promise<RenderOutput> {
  await Promise.all([loadFont(), loadArtFont()]);
  const { bitmap, texture } = input;
  const w = bitmap.width;
  const h = bitmap.height;
  const s = Math.min(w, h);
  const S = input.hd ? Math.max(s, 1080) : s;
  const k = S / 900;
  const sx = w > h ? (w - s) * input.cropPos : 0;
  const sy = h > w ? (h - s) * input.cropPos : 0;

  const base = makeCanvas(S);
  const bctx = base.getContext('2d')!;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(bitmap, sx, sy, s, s, 0, 0, S, S);

  let chosen: FixedPlacement = input.placement === 'auto' ? 'center' : input.placement;
  const text = input.text.trim();

  if (text) {
    const L = layout(bctx, text, S);
    if (input.placement === 'auto') {
      const ranked = rankPlacements(base, S, L);
      chosen = ranked[input.shuffle % ranked.length];
    }
    const o = originFor(chosen, S, L);

    // 1) big, soft shadow: thickened text, offset down, heavily blurred
    const sh = makeCanvas(S);
    drawText(sh.getContext('2d')!, L, o, SHADOW, 3 * k, 10 * k, 8 * k);
    const shBlur = makeCanvas(S);
    const shCtx = shBlur.getContext('2d')!;
    blurInto(shCtx, sh, 16 * k, SHADOW);
    blurInto(shCtx, sh, 16 * k, SHADOW); // twice = denser core, like the original look
    bctx.save();
    bctx.globalAlpha = 0.55;
    bctx.drawImage(shBlur, 0, 0);
    bctx.restore();

    // 2) tight shadow for separation
    const tight = makeCanvas(S);
    drawText(tight.getContext('2d')!, L, o, '#000', 2 * k, 3 * k);
    blurInto(bctx, tight, 2 * k, '#000', 0.5);

    // 3) the yellow text, slightly soft. Textures get the same blur as the classic look (aky, 2027-01-01)
    const letters = makeCanvas(S);
    const lctx = letters.getContext('2d')!;
    if (texture) await drawTextured(lctx, S, L, o, texture);
    else drawText(lctx, L, o, YELLOW);
    softenInto(bctx, letters, SOFT * k);

    free(sh, shBlur, tight, letters);
  }

  if (input.watermark) await drawWatermark(base);

  const blob = await new Promise<Blob>((resolve, reject) =>
    base.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), input.lossless ? 'image/png' : 'image/jpeg', JPEG_QUALITY),
  );
  free(base);
  return { blob, placement: chosen, size: S };
}
