import type { FixedPlacement } from '../render';
import type { PaintJob } from './paint';
import type { ArtColor, ArtStyle, Coat, Lettering, Palette } from './styles';
import { bubbleMask, drawConvo, layoutConvo, type Message } from './convo';
import { drawEmoji, letterMask, loadArtFont, sampleLetter, type Emoji } from './text';
import { drawWatermark } from './watermark';

/** Sends paint jobs to a worker so typing stays smooth. Paints on the page itself if workers are blocked. */

type Pixels = Uint8ClampedArray<ArrayBuffer>;
type Waiting = { job: PaintJob; done: (p: Pixels) => void; fail: (e: Error) => void };

function paintHere({ job, done, fail }: Waiting) {
  import('./paint').then(({ paint }) => done(paint(job))).catch(fail);
}

function makePainter() {
  const waiting = new Map<number, Waiting>();
  let worker: Worker | null | undefined;
  let nextId = 0;

  const start = () => {
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<{ id: number; pixels?: Pixels }>) => {
        const w = waiting.get(data.id);
        waiting.delete(data.id);
        if (data.pixels) w?.done(data.pixels);
        else w?.fail(new Error('Paint failed'));
      };
      worker.onerror = () => {
        worker = null;
        const left = [...waiting.values()];
        waiting.clear();
        left.forEach(paintHere);
      };
    } catch {
      worker = null;
    }
  };

  return (job: PaintJob): Promise<Pixels> =>
    new Promise((done, fail) => {
      if (worker === undefined) start();
      if (!worker) return paintHere({ job, done, fail });
      const id = nextId++;
      waiting.set(id, { job, done, fail });
      worker.postMessage({ id, job });
    });
}

/** Your picture. */
const paint = makePainter();
/** The wall, the small previews and the full-size copy, apart so they never hold up your picture. */
const paintExtras = makePainter();

async function toBlob(
  pixels: Pixels,
  size: number,
  type: string,
  quality?: number,
  emoji: Emoji[] = [],
  sign?: (canvas: HTMLCanvasElement) => Promise<void>,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(pixels, size, size), 0, 0);
  drawEmoji(ctx, emoji, size);
  try {
    await sign?.(canvas);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), type, quality),
    );
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** Art and convo images are always 1080 × 1080 (aky, 2026-12-31). Saving and copying paint the same picture again, lossless. */
export const ART_SIZE = 1080;

export interface ArtInput {
  text: string;
  placement: FixedPlacement;
  palette: Palette;
  background: Coat;
  texture: Coat;
  lettering: Lettering;
  /** Signs the picture at the bottom. */
  watermark: boolean;
}

export async function renderArt(input: ArtInput, size = ART_SIZE, lossless = false): Promise<Blob> {
  await loadArtFont();
  const { palette } = input;
  const letters = input.text.trim() ? letterMask(input.text, input.placement, input.lettering, size) : null;
  const pixels = await (lossless ? paintExtras : paint)({
    size,
    span: 1080,
    offset: 0,
    style: input.background,
    color: palette.bg,
    strength: 0.6,
    text: letters
      ? { alpha: letters.alpha, px: letters.px, style: input.texture, color: palette.text, edge: palette.edge, soft: letters.soft, solid: 0.55 }
      : undefined,
  });
  const sign = input.watermark ? drawWatermark : undefined;
  return lossless
    ? toBlob(pixels, size, 'image/png', undefined, letters?.emoji, sign)
    : toBlob(pixels, size, 'image/jpeg', 0.92, letters?.emoji, sign);
}

export interface ConvoInput extends Omit<ArtInput, 'text' | 'placement'> {
  messages: Message[];
}

export async function renderConvo(input: ConvoInput, size = ART_SIZE, lossless = false): Promise<Blob> {
  await loadArtFont();
  const { palette, lettering } = input;
  const layout = layoutConvo(input.messages, lettering);
  const pixels = await (lossless ? paintExtras : paint)({
    size,
    span: 1080,
    offset: 0,
    style: input.background,
    color: palette.bg,
    strength: 0.6,
    text: {
      alpha: bubbleMask(layout, size),
      px: 90,
      style: input.texture,
      color: palette.text,
      edge: palette.edge,
      solid: 0.85,
    },
  });
  const finish = async (canvas: HTMLCanvasElement) => {
    drawConvo(canvas, layout, palette, lettering);
    if (input.watermark) await drawWatermark(canvas);
  };
  return lossless
    ? toBlob(pixels, size, 'image/png', undefined, [], finish)
    : toBlob(pixels, size, 'image/jpeg', 0.92, [], finish);
}

/** Yellow letters made of a texture, on nothing. Everything is in units of a 1080 square. */
export async function paintLetters(alpha: Uint8ClampedArray, size: number, span: number, px: number, style: ArtStyle) {
  const pixels = await paint({
    size,
    span,
    offset: 0,
    style: null,
    color: 'blue',
    strength: 1,
    cutout: true,
    // letters on a photo stay mostly filled, or busy photos show through them
    text: { alpha, px, style, color: 'yellow', solid: 0.55 },
  });
  return new ImageData(pixels, size, size);
}

/** The painted wall behind the site: always blue, and calm enough to read on. */
export async function renderBackdrop(style: Coat, size: number): Promise<Blob> {
  const pixels = await paintExtras({ size, span: 1080, offset: 0, style, color: 'blue', strength: 0.55 });
  return toBlob(pixels, size, 'image/jpeg', 0.85);
}

export const THUMB_SIZE = 144;

export function backgroundThumb(style: Coat, color: ArtColor): Promise<Pixels> {
  // paper needs a wider look, or its stacked sheets fall outside the preview
  const span = style === 'paper' || style === 'halftone' ? 1080 : 380;
  return paintExtras({ size: THUMB_SIZE, span, offset: (1080 - span) / 2, style, color, strength: 0.8 });
}

export async function textureThumb(style: Coat, palette: Palette): Promise<Pixels> {
  await loadArtFont();
  const span = 210;
  const px = 270;
  return paintExtras({
    size: THUMB_SIZE,
    span,
    offset: 0,
    style: null,
    color: palette.bg,
    strength: 1,
    text: { alpha: sampleLetter(THUMB_SIZE, span, px), px, style, color: palette.text, edge: palette.edge },
  });
}
