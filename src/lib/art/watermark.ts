import logoUrl from '../../assets/logo.png';
import { RAMPS, type Lettering, type Palette } from './styles';
import { font } from './text';

/** The small signature at the bottom. The logo is the "i", so it reads "i say things in yellow text" (aky, 2026-12-31). */
const WORDS = 'say things in yellow text';
const PX = 24;
const LOGO = 30;
const GAP = 8;
/** From the bottom edge of the picture to the middle of the line. */
const UP = 42;

let logoPromise: Promise<HTMLImageElement | null> | null = null;
function loadLogo() {
  logoPromise ??= (async () => {
    const img = new Image();
    img.src = logoUrl;
    try {
      await img.decode();
      return img;
    } catch {
      logoPromise = null;
      return null;
    }
  })();
  return logoPromise;
}

export async function drawWatermark(canvas: HTMLCanvasElement, palette: Palette, lettering: Lettering) {
  const logo = await loadLogo();
  const ctx = canvas.getContext('2d')!;
  const k = canvas.width / 1080;
  ctx.save();
  ctx.scale(k, k);
  ctx.font = font(PX, lettering);
  const lead = logo ? LOGO + GAP : 0;
  const x = (1080 - lead - ctx.measureText(WORDS).width) / 2;
  const y = canvas.height / k - UP;
  if (logo) {
    ctx.imageSmoothingQuality = 'high';
    ctx.beginPath();
    ctx.roundRect(x, y - LOGO / 2, LOGO, LOGO, 5);
    ctx.save();
    ctx.clip();
    ctx.drawImage(logo, x, y - LOGO / 2, LOGO, LOGO);
    ctx.restore();
  }
  // yellow and white can't be read on each other this small, so those pairs sign in blue
  ctx.fillStyle = ctx.strokeStyle = `rgb(${RAMPS[palette.edge ? 'blue' : palette.text].base.join()})`;
  ctx.fillText(WORDS, x + lead, y + PX * 0.3);
  if (lettering === 'hand') {
    // the pen is too thin at this size on a busy background
    ctx.lineWidth = 0.7;
    ctx.lineJoin = 'round';
    ctx.strokeText(WORDS, x + lead, y + PX * 0.3);
  }
  ctx.restore();
}
