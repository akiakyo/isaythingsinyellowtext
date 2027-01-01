import boldUrl from '@fontsource/tinos/files/tinos-latin-700-normal.woff2';
import boldExtUrl from '@fontsource/tinos/files/tinos-latin-ext-700-normal.woff2';
import handUrl from '@fontsource/coming-soon/files/coming-soon-latin-400-normal.woff2';
import { softenInto, makeCanvas, free } from '../canvas/blur';
import { CONDENSE, fontStack, loadFont, SOFT } from '../canvas/serif';
import type { FixedPlacement } from '../render';
import { hash } from './noise';
import type { Lettering } from './styles';

/**
 * Lettering for the art images, small with open lines (aky, 2026-12-31). Handwritten is a thin
 * pen where no two letters sit quite the same. Typed is the thin Times-style serif of the photo
 * captions (aky, 2027-01-01). Chat bubbles and previews use its bold cut.
 */

const FAMILY = 'IsayArtSerif';
const EXTENDED = 'U+0100-02BA, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20C0';
const U = 1080;
const MARGIN = 84;
const SIZE = 70;
const LEADING: Record<Lettering, number> = { hand: 1.7, serif: 1.5 };
const HAND = 'IsayHand';
/** Extra room between handwritten words, in letter sizes. */
const WORD_GAP = 0.34;

let fontPromise: Promise<void> | null = null;
export function loadArtFont(): Promise<void> {
  fontPromise ??= Promise.all([
    loadFont().then(() => []),
    new FontFace(FAMILY, `url(${boldUrl})`, { weight: '700' }).load(),
    new FontFace(HAND, `url(${handUrl})`).load(),
    new FontFace(FAMILY, `url(${boldExtUrl})`, { weight: '700', unicodeRange: EXTENDED }).load(),
  ])
    .then((faces) => faces.flat().forEach((f) => document.fonts.add(f)))
    .catch(() => undefined);
  return fontPromise;
}

export const font = (px: number, lettering: Lettering = 'serif') =>
  lettering === 'hand'
    ? `400 ${px}px ${HAND}, "Segoe Print", "Bradley Hand", cursive`
    : `700 ${px}px ${FAMILY}, "Times New Roman", Times, serif`;

/** Splits into what a person sees as letters, so emoji and accents stay whole. */
const letters = (line: string): string[] =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(line), (s) => s.segment)
    : Array.from(line);

const isEmoji = (letter: string) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(letter);

/** An emoji and where it goes. They keep their own colors, so they are drawn after the painting. */
export interface Emoji {
  letter: string;
  x: number;
  y: number;
  px: number;
  /** Squeezed in width, like the letters around it. */
  squeeze?: number;
}

// the handwriting has no peso sign, so it is a P with two strokes through it
const advance = (ctx: CanvasRenderingContext2D, letter: string, px: number, lettering: Lettering) =>
  ctx.measureText(lettering === 'hand' && letter === '₱' ? 'P' : letter).width +
  (lettering === 'hand' && letter === ' ' ? px * WORD_GAP : 0);

/** Writes one line letter by letter. Handwritten ones each get their own small tilt, size and height. */
export function write(
  ctx: CanvasRenderingContext2D,
  line: string,
  left: number,
  baseline: number,
  px: number,
  row: number,
  lettering: Lettering,
  emoji: Emoji[],
) {
  let x = left;
  letters(line).forEach((letter, i) => {
    const width = advance(ctx, letter, px, lettering);
    if (isEmoji(letter)) emoji.push({ letter, x, y: baseline, px });
    else if (lettering === 'serif') ctx.fillText(letter, x, baseline);
    else if (letter !== ' ') {
      const off = (n: number) => hash(i, row, n) - 0.5;
      const size = 1 + off(3) * 0.12;
      const glyph = letter === '₱' ? 'P' : letter;
      ctx.save();
      ctx.translate(x + width / 2 + off(1) * px * 0.03, baseline + off(2) * px * 0.075);
      ctx.rotate(off(4) * 0.12);
      ctx.scale(size, size * (1 + off(5) * 0.08));
      ctx.fillText(glyph, -width / 2, 0);
      // a slightly fuller pen, so the texture has something to show on
      ctx.lineWidth = px * 0.018;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeText(glyph, -width / 2, 0);
      if (letter === '₱') {
        ctx.lineWidth = px * 0.06;
        ctx.beginPath();
        for (const up of [0.6, 0.45]) {
          ctx.moveTo(-width * 0.56, -px * up);
          ctx.lineTo(width * 0.56, -px * (up + 0.02));
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    x += width;
  });
}

export const lineWidth = (ctx: CanvasRenderingContext2D, line: string, px: number, lettering: Lettering) =>
  letters(line).reduce((w, l) => w + advance(ctx, l, px, lettering), 0);

/** Wraps one message. A word too long for the line is cut wherever it has to be. */
export function wrapLoose(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  px: number,
  lettering: Lettering,
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (lineWidth(ctx, next, px, lettering) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const letter of letters(word)) {
      if (line && lineWidth(ctx, line + letter, px, lettering) > width) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  lines.push(line);
  return lines;
}

type Measure = (line: string) => number;

function wrap(measure: Measure, paragraphs: string[][], width: number): string[] | null {
  const lines: string[] = [];
  for (const words of paragraphs) {
    let line = '';
    for (const word of words) {
      if (measure(word) > width) return null;
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** Draws the words into a mask: how much of every pixel the letters cover. */
export function letterMask(text: string, placement: FixedPlacement, lettering: Lettering, size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // the typed letters are squeezed, so everything across is measured in wider units
  const squeeze = lettering === 'serif' ? CONDENSE : 1;
  const across = U / squeeze;
  const margin = MARGIN / squeeze;
  ctx.scale(size / across, size / U);

  const paragraphs = text
    .split('\n')
    .map((p) => p.trim().split(/\s+/).filter(Boolean))
    .filter((p) => p.length);
  const width = (placement === 'center' ? 800 : 640) / squeeze;
  const tallest = 640;

  let px = SIZE;
  const measure: Measure = (line) =>
    lettering === 'hand' || isEmoji(line)
      ? lineWidth(ctx, line, px, lettering)
      : ctx.measureText(line).width;
  let lines: string[] | null = null;
  for (; px > 14; px -= 2) {
    ctx.font = lettering === 'serif' ? fontStack(px) : font(px, lettering);
    lines = wrap(measure, paragraphs, width);
    if (lines && lines.length * px * LEADING[lettering] <= tallest) break;
  }
  if (!lines) lines = paragraphs.map((p) => p.join(' '));

  // even out the lines: the narrowest box that still needs the same number of them
  let lo = 0;
  let hi = width;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    const tried = wrap(measure, paragraphs, mid);
    if (tried && tried.length === lines.length) {
      hi = mid;
      lines = tried;
    } else lo = mid;
  }

  const box = ctx.measureText('Hgy');
  const lead = px * LEADING[lettering];
  const height = box.actualBoundingBoxAscent + lead * (lines.length - 1) + box.actualBoundingBoxDescent;
  const top = placement === 'center' ? (U - height) / 2 : placement.startsWith('top') ? MARGIN : U - MARGIN - height;
  const side = placement === 'center' ? 'center' : placement.endsWith('right') ? 'right' : 'left';
  const emoji: Emoji[] = [];
  lines.forEach((line, i) => {
    const w = measure(line);
    const x = side === 'center' ? (across - w) / 2 : side === 'right' ? across - margin - w : margin;
    const y = top + box.actualBoundingBoxAscent + i * lead;
    if (lettering === 'hand' || isEmoji(line)) write(ctx, line, x, y, px, i, lettering, emoji);
    else ctx.fillText(line, x, y);
  });

  const { data } = ctx.getImageData(0, 0, size, size);
  const alpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
  canvas.width = canvas.height = 0;
  return { alpha, px, soft: px * SOFT, emoji: emoji.map((e) => ({ ...e, x: e.x * squeeze, squeeze })) };
}

/** Puts the emoji on top of the finished painting, as soft as the letters. */
export function drawEmoji(ctx: CanvasRenderingContext2D, emoji: Emoji[], size: number) {
  if (!emoji.length) return;
  const layer = makeCanvas(size);
  const lctx = layer.getContext('2d')!;
  const k = size / U;
  for (const e of emoji) {
    lctx.setTransform(k * (e.squeeze ?? 1), 0, 0, k, e.x * k, e.y * k);
    lctx.font = font(e.px);
    lctx.fillText(e.letter, 0, 0);
  }
  softenInto(ctx, layer, emoji[0].px * SOFT * k);
  free(layer);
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
