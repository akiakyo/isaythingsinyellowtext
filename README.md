<p align="center">
  <img src="src/assets/logo.png" width="112" alt="isaythingsinyellowtext logo: a white letter i on blue paint">
</p>

<h1 align="center">isaythingsinyellowtext</h1>

<p align="center">
  Put your words on a photo in yellow text, or on a painted background.<br>
  Every image comes out square, ready to post.
</p>

<p align="center">
  <a href="https://isaythingsinyellowtext.vercel.app"><b>isaythingsinyellowtext.vercel.app</b></a>
</p>

| Your Photo | Art Background | Convo |
| :---: | :---: | :---: |
| <img src="docs/readme/photo.jpg" width="260" alt="Yellow caption on a sunset: you would have loved this one"> | <img src="docs/readme/art.jpg" width="260" alt="Yellow handwriting on blue oil paint: i still save you the window seat"> | <img src="docs/readme/convo.jpg" width="260" alt="A short chat in yellow bubbles on blue watercolor"> |

More from Art Background:

<p align="center">
  <img src="docs/readme/plain.jpg" width="260" alt="Blue serif text on plain yellow: text me when you get home">
  <img src="docs/readme/mosaic.jpg" width="260" alt="White serif text on blue mosaic: we were so young that summer">
  <img src="docs/readme/lino.jpg" width="260" alt="Blue handwriting on white linocut: come over, i made too much">
</p>

## What it does

**Your Photo**
- Crops to a square. A slider moves the crop.
- Soft yellow serif letters with a blurry shadow, plain or in one of ten textures.
- Auto finds the darkest, calmest spot for the words, or you pick the spot.

**Art Background**
- No photo needed. Pick from seven color pairs in white, yellow and blue.
- A plain background, or one of ten painted ones: oil, paper, linocut, thread, dry brush, mosaic, chalk, watercolor, halftone and engraving.
- Handwritten or typed letters, in a texture that matches the background or a different one.

**Convo**
- Turns up to 12 messages into chat bubbles, in the same colors and backgrounds.

Save, copy or share the result. Copy Image gives a lossless PNG. The watermark is off unless you turn it on.

## Your photo stays yours

Everything runs in your browser and there is no backend. Your photo is never uploaded. It is removed from the page when you save, share or tap Remove Photo.

## Run it

```bash
npm install
npm run dev
```

`npm run build` puts the site in `dist/`, and `npm run preview` opens that build. Built with React, TypeScript and Vite.

## Where things are

| Path | What it does |
| --- | --- |
| `src/App.tsx` | The page and everything you can do on it |
| `src/components/` | Pickers, the convo editor and the painted wall behind the site |
| `src/lib/render.ts` | Photo captions: crop, line breaks, placement, shadows, export |
| `src/lib/art/` | The painter: styles, textures, lettering and chat bubbles. It runs in a worker so typing stays smooth |
| `src/lib/canvas/` | The thin serif and the blur, shared by photos and art |
| `src/lib/save.ts` | Saving the image |
| `docs/readme/` | The pictures on this page, made with the app |

To change the photo look, start with the constants at the top of `src/lib/render.ts`.

## Fonts

| Font | Used for | License |
| --- | --- | --- |
| Liberation Serif | Photo captions and typed letters | [SIL OFL 1.1](src/assets/LiberationSerif-LICENSE.txt) |
| Coming Soon | Handwritten letters | [Apache 2.0](src/assets/ComingSoon-LICENSE.txt) |
| Tinos Bold | Typed chat bubbles and texture previews | [See license](src/assets/Tinos-LICENSE.txt) |
