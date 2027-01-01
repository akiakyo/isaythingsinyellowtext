export function makeCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

/** Releases a canvas's pixel memory right away. */
export function free(...cs: HTMLCanvasElement[]) {
  for (const c of cs) {
    c.width = 0;
    c.height = 0;
  }
}

/** Asks the prototype, because setting a filter on a context always seems to work. */
const canFilter = () => 'filter' in CanvasRenderingContext2D.prototype;

/** Draws a layer of many colours blurred. Without canvas filters it adds up shifted copies, across and then down. */
export function softenInto(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, sigma: number) {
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
export function blurInto(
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
