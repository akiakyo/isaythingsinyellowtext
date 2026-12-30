import { useEffect, useRef } from 'react';
import { backgroundThumb, textureThumb, THUMB_SIZE } from '../../lib/art/client';
import { RAMPS, type ArtStyle, type Palette } from '../../lib/art/styles';

interface Props {
  kind: 'background' | 'texture';
  style: ArtStyle;
  palette: Palette;
}

/** A small live painting of one style in the chosen colors. */
export function ArtThumb({ kind, style, palette }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let stale = false;
    // the big preview goes first, the small ones follow
    const timer = window.setTimeout(async () => {
      if (stale) return;
      try {
        const pixels = await (kind === 'background' ? backgroundThumb(style, palette.bg) : textureThumb(style, palette));
        if (!stale) canvas.current?.getContext('2d')?.putImageData(new ImageData(pixels, THUMB_SIZE, THUMB_SIZE), 0, 0);
      } catch {
        // the plain color behind it still shows
      }
    }, 220);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [kind, style, palette]);

  return (
    <canvas
      ref={canvas}
      width={THUMB_SIZE}
      height={THUMB_SIZE}
      aria-hidden="true"
      style={{ background: `rgb(${RAMPS[palette.bg].base.join()})` }}
    />
  );
}
