# isaythingsinyellowtext

Put your words on a photo in yellow text, or on a painted background, and save it. Every image comes out square (1:1).

Built with React + TypeScript + Vite. Everything runs in the browser. There is no backend.

## Features

- **Art backgrounds.** No photo needed: pick one of seven pairs of white, yellow and blue, a plain background or one of ten painted ones (oil, paper, linocut, thread, dry brush, mosaic, chalk, watercolor, halftone, engraving) and a text texture that matches it or doesn't. The letters have the same soft blur as photo captions.
- **Convo.** Type up to 12 messages, choose who said each one, and they turn into chat bubbles in the same colors, backgrounds and lettering. Your own bubbles are painted in the texture. Long convos get smaller letters so they fit.
- **Watermark.** Off by default. A toggle signs the image at the bottom with the logo and "say things in yellow text".
- **Full-quality copy.** Copy Image gives a lossless PNG. Art and convo images are always 1080 × 1080.
- **1:1 output.** Photos are cropped to a square, and a slider moves the crop on portrait or landscape photos.
- **The yellow text look.** Times New Roman style serif (bundled Liberation Serif, so it looks the same on every phone), squeezed to 86% width, yellow `#FFD600`, slightly soft, with a big diffuse drop shadow, a tight shadow and a light JPEG crunch.
- **Text position.** Center, top left, top right, bottom left or bottom right. **Auto** picks the darkest, calmest spot, and "Try Another Spot" cycles through the others.
- **Line breaks.** Long captions wrap on their own into balanced lines, up to 3, shrinking a little if needed. Press Enter to break a line yourself.
- **Text textures on photos.** The classic plain yellow, or the same ten textures as the art images, with the same thin letters, blur and JPEG crunch as the classic.
- **HD photo export.** 1080 × 1080 or bigger (toggle).
- **Temporary photos.** The photo is decoded in memory only. It is never uploaded, never put in localStorage, and is closed and removed from the page after **Save**, **Share** or **Remove Photo**.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
npm run preview  # preview the build
```

`vite.config.ts` uses `base: './'`, so `dist/` works from any folder (GitHub Pages, Cloudflare Pages, Netlify, etc.).

## Code map

| File | What it does |
| --- | --- |
| `src/lib/render.ts` | The renderer: crop, line wrapping and balancing, auto placement, shadows, blur, JPEG export. All sizes are written for a 900 px square and scaled. |
| `src/lib/canvas/` | Shared by photos and art: the thin serif (`serif.ts`) and the blur (`blur.ts`). |
| `src/lib/save.ts` | Saving: a normal browser download, or the Claude artifact `downloads` capability when it runs as an artifact. |
| `src/lib/art/` | The painter for art backgrounds. `styles.ts` holds the styles and colors, `fields.ts` one texture per style, `paint.ts` the lettering and shadows, `worker.ts` and `client.ts` keep it off the main thread. |
| `src/components/art/` | The color, background and text texture pickers. |
| `src/components/convo/` | The message editor for convos. `src/lib/art/convo.ts` lays out and draws the bubbles. |
| `src/components/shared/Backdrop.tsx` | The painted wall behind the site, in the style you picked. |
| `src/App.tsx` | The UI and the temporary-image handling. |
| `src/index.css` | Styles. |

To tweak the look, change the constants at the top of `render.ts` (`YELLOW`, `JPEG_QUALITY`, `MAX_LINES`), `CONDENSE` in `canvas/serif.ts`, or the sizes inside `renderCaption`.

## Font

Art lettering is handwritten in Coming Soon (`@fontsource/coming-soon`, Apache License 2.0, see `src/assets/ComingSoon-LICENSE.txt`), with every letter tilted and sized a little differently. The Typed option uses Liberation Serif, like the photo captions. Typed chat bubbles and the texture previews use Tinos Bold (`@fontsource/tinos`), the bold cut of the same Times-metric design. Liberation Serif is metric-compatible with Times New Roman and licensed under the SIL Open Font License 1.1. See `src/assets/LiberationSerif-LICENSE.txt` and `src/assets/Tinos-LICENSE.txt`.
