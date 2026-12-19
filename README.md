# isaythingsinyellowtext

Put your words on a photo in yellow text and save it as a square (1:1) image.

Built with React + TypeScript + Vite. Everything runs in the browser. There is no backend.

## Features

- **1:1 output.** Photos are cropped to a square, and a slider moves the crop on portrait or landscape photos.
- **The yellow text look.** Times New Roman style serif (bundled Liberation Serif, so it looks the same on every phone), squeezed to 86% width, yellow `#FFD600`, slightly soft, with a big diffuse drop shadow, a tight shadow and a light JPEG crunch.
- **Text position.** Center, top left, top right, bottom left or bottom right. **Auto** picks the darkest, calmest spot, and "Try another spot" cycles through the others.
- **Line breaks.** Long captions wrap on their own into balanced lines, up to 3, shrinking a little if needed. Press Enter to break a line yourself.
- **HD export.** 1080 × 1080 or bigger (toggle).
- **Temporary photos.** The photo is decoded in memory only. It is never uploaded, never put in localStorage, and is closed and removed from the page after **Save**, **Share** or **Generate again**.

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
| `src/lib/save.ts` | Saving: a normal browser download, or the Claude artifact `downloads` capability when it runs as an artifact. |
| `src/App.tsx` | The UI and the temporary-image handling. |
| `src/index.css` | Styles. |

To tweak the look, change the constants at the top of `render.ts` (`CONDENSE`, `YELLOW`, `JPEG_QUALITY`, `MAX_LINES`) or the sizes inside `renderCaption`.

## Font

Liberation Serif is metric-compatible with Times New Roman and licensed under the SIL Open Font License 1.1. See `src/assets/LiberationSerif-LICENSE.txt`.
