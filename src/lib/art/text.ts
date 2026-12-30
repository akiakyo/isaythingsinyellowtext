import boldUrl from '@fontsource/tinos/files/tinos-latin-700-normal.woff2';
import boldExtUrl from '@fontsource/tinos/files/tinos-latin-ext-700-normal.woff2';
import type { FixedPlacement } from '../render';

/**
 * Lettering for the art images: the same Times-style serif as the photo captions, small with
 * open lines, but bold, because thin strokes leave no room for texture.
 */

const FAMILY = 'IsayArtSerif';
const EXTENDED = 'U+0100-02BA, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20C0';
const U = 1080;
/** The picture is 6:5, so this much of the square is trimmed off the top and bottom. */
const TRIM = 90;
const MARGIN = 84;
const SIZE = 76;
const LEADING = 1.5;

let fontPromise: Promise<void> | null = null;
export function loadArtFont(): Promise<void> {
  fontPromise ??= Promise.all([
    new FontFace(FAMILY, `url(${boldUrl})`, { weight: '700' }).load(),
    new FontFace(FAMILY, `url(${boldExtUrl})`, { weight: '700', unicodeRange: EXTENDED }).load(),
  ])
    .then((faces) => faces.forEach((f) => document.fonts.add(f)))
    .catch(() => undefined);
  return fontPromise;
}

const font = (px: number) => `700 ${px}px ${FAMILY}, "Times New Roman", Times, serif`;

function wrap(ctx: CanvasRenderingContext2D, paragraphs: string[][], width: number): string[] | null {
  const lines: string[] = [];
  for (const words of paragraphs) {
    let line = '';
    for (const word of words) {
      if (ctx.measureText(word).width > width) return null;
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** Draws the words into a mask: how much of every pixel the letters cover. */
export function letterMask(text: string, placement: FixedPlacement, size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(size / U, size / U);

  const paragraphs = text
    .split('\n')
    .map((p) => p.trim().split(/\s+/).filter(Boolean))
    .filter((p) => p.length);
  const width = placement === 'center' ? 760 : 620;
  const tallest = 640;

  let px = SIZE;
  let lines: string[] | null = null;
  for (; px > 14; px -= 2) {
    ctx.font = font(px);
    lines = wrap(ctx, paragraphs, width);
    if (lines && lines.length * px * LEADING <= tallest) break;
  }
  if (!lines) lines = paragraphs.map((p) => p.join(' '));

  // even out the lines: the narrowest box that still needs the same number of them
  let lo = 0;
  let hi = width;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    const tried = wrap(ctx, paragraphs, mid);
    if (tried && tried.length === lines.length) {
      hi = mid;
      lines = tried;
    } else lo = mid;
  }

  const box = ctx.measureText('Hgy');
  const lead = px * LEADING;
  const height = box.actualBoundingBoxAscent + lead * (lines.length - 1) + box.actualBoundingBoxDescent;
  const top = placement === 'center' ? (U - height) / 2 : placement.startsWith('top') ? TRIM + MARGIN : U - TRIM - MARGIN - height;
  const side = placement === 'center' ? 'center' : placement.endsWith('right') ? 'right' : 'left';
  ctx.textAlign = side;
  const x = side === 'center' ? U / 2 : side === 'right' ? U - MARGIN : MARGIN;
  lines.forEach((line, i) => ctx.fillText(line, x, top + box.actualBoundingBoxAscent + i * lead));

  const { data } = ctx.getImageData(0, 0, size, size);
  const alpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
  canvas.width = canvas.height = 0;
  return { alpha, px };
}

/** One big letter, for the texture previews. */
export function sampleLetter(size: number, span: number, px: number): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(size / span, size / span);
  ctx.font = font(px);
  ctx.textAlign = 'center';
  const box = ctx.measureText('a');
  ctx.fillText('a', span / 2, (span + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  const { data } = ctx.getImageData(0, 0, size, size);
  const alpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
  return alpha;
}
