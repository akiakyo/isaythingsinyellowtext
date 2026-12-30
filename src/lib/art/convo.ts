import { hash } from './noise';
import { RAMPS, type Lettering, type Palette } from './styles';
import { font, lineWidth, wrapLoose, write, type Emoji } from './text';

/** Chat bubbles for the convo images: theirs are outlined on the left, yours are painted on the right. */

export type Side = 'them' | 'me';
export interface Message {
  side: Side;
  text: string;
}

interface Bubble {
  side: Side;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  /** Whether the same person's bubble sits right above or below, which squares that corner. */
  above: boolean;
  below: boolean;
}

export interface ConvoLayout {
  bubbles: Bubble[];
  px: number;
  /** Height of the picture when it is 1080 wide. */
  height: number;
}

const U = 1080;
const EDGE = 76;
const FACE = 58;
const THEM_X = EDGE + FACE + 16;
const TOP = 60;
const BOTTOM = 92;
const LINE = 1.28;

function place(ctx: CanvasRenderingContext2D, messages: Message[], lettering: Lettering, px: number) {
  ctx.font = font(px, lettering);
  const padX = px * 0.58;
  const padY = px * 0.34;
  const bubbles: Bubble[] = [];
  let y = 0;
  messages.forEach((m, i) => {
    const above = messages[i - 1]?.side === m.side;
    if (i) y += px * (above ? 0.16 : 0.66);
    const lines = wrapLoose(ctx, m.text, 640, px, lettering);
    const w = Math.max(...lines.map((l) => lineWidth(ctx, l, px, lettering))) + padX * 2;
    const h = lines.length * px * LINE + padY * 2;
    bubbles.push({
      side: m.side,
      x: m.side === 'me' ? U - EDGE - w : THEM_X,
      y,
      w,
      h,
      lines,
      above,
      below: messages[i + 1]?.side === m.side,
    });
    y += h;
  });
  return { bubbles, total: y };
}

/** 6:5 like the other art. A long convo gets smaller letters, and then a square picture. */
export function layoutConvo(messages: Message[], lettering: Lettering): ConvoLayout {
  const ctx = document.createElement('canvas').getContext('2d')!;
  let px = 46;
  let height = 900;
  let placed = place(ctx, messages, lettering, px);
  for (; placed.total > height - TOP - BOTTOM && px > 18; ) {
    if (px <= 38) height = U;
    if (placed.total <= height - TOP - BOTTOM) break;
    px -= 2;
    placed = place(ctx, messages, lettering, px);
  }
  const top = TOP + Math.max(0, (height - TOP - BOTTOM - placed.total) / 2);
  placed.bubbles.forEach((b) => (b.y += top));
  return { bubbles: placed.bubbles, px, height };
}

function bubblePath(ctx: CanvasRenderingContext2D, b: Bubble, px: number) {
  const r = Math.min(b.h / 2, px * 0.82);
  const s = px * 0.2;
  const up = b.above ? s : r;
  const down = b.below ? s : r;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, b.side === 'me' ? [r, up, down, r] : [up, r, r, down]);
}

/** Your bubbles as a mask, so the painter can fill them with the texture. */
export function bubbleMask(layout: ConvoLayout, size: number): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(size / U, size / U);
  // pictures are painted square and trimmed evenly at the top and bottom
  ctx.translate(0, (U - layout.height) / 2);
  for (const b of layout.bubbles) {
    if (b.side !== 'me') continue;
    bubblePath(ctx, b, layout.px);
    ctx.fill();
  }
  const { data } = ctx.getImageData(0, 0, size, size);
  const alpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
  canvas.width = canvas.height = 0;
  return alpha;
}

/** A blank profile picture: a disc with a head and shoulders cut out of it. */
function face(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  const r = FACE / 2;
  const cut = new Path2D();
  cut.arc(cx, cy, r, 0, Math.PI * 2);
  cut.closePath();
  cut.moveTo(cx + r * 0.36, cy - r * 0.24);
  cut.arc(cx, cy - r * 0.24, r * 0.36, 0, Math.PI * 2);
  cut.closePath();
  cut.moveTo(cx - r * 0.62, cy + r * 0.74);
  cut.bezierCurveTo(cx - r * 0.55, cy + r * 0.1, cx + r * 0.55, cy + r * 0.1, cx + r * 0.62, cy + r * 0.74);
  cut.quadraticCurveTo(cx, cy + r * 1.1, cx - r * 0.62, cy + r * 0.74);
  cut.closePath();
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fill(cut, 'evenodd');
  ctx.restore();
}

/** Everything on top of the painting: their bubbles, the faces and all the words. */
export function drawConvo(canvas: HTMLCanvasElement, layout: ConvoLayout, palette: Palette, lettering: Lettering) {
  const { px, bubbles } = layout;
  const ctx = canvas.getContext('2d')!;
  const paper = `rgb(${RAMPS[palette.bg].base.join()})`;
  const ink = `rgb(${RAMPS[palette.edge ? 'blue' : palette.text].base.join()})`;
  const onMine = `rgb(${(palette.text === 'blue' ? RAMPS[palette.bg].light : RAMPS.blue.dark).join()})`;
  const emoji: Emoji[] = [];
  ctx.save();
  ctx.scale(canvas.width / U, canvas.width / U);

  bubbles.forEach((b, i) => {
    const mine = b.side === 'me';
    if (!mine) {
      bubblePath(ctx, b, px);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (!b.below) {
        ctx.fillStyle = ink;
        face(ctx, EDGE + FACE / 2, b.y + b.h - FACE / 2);
      }
    }
    ctx.fillStyle = ctx.strokeStyle = mine ? onMine : ink;
    ctx.font = font(px, lettering);
    b.lines.forEach((line, l) => {
      const y = b.y + px * 0.34 + px * LINE * (l + 0.5) + px * 0.29;
      write(ctx, line, b.x + px * 0.58, y, px, Math.floor(hash(i, l) * 997), lettering, emoji);
    });
  });
  for (const e of emoji) {
    ctx.font = font(e.px, lettering);
    ctx.fillText(e.letter, e.x, e.y);
  }
  ctx.restore();
}
