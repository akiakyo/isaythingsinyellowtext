import fontUrl from '../../assets/LiberationSerif-Regular.ttf';

/** The thin Times-style serif of the classic yellow text, squeezed a little. */

const FAMILY = 'IsayYellowSerif';
export const CONDENSE = 0.86;
/** Blur on the letters, in letter sizes. */
export const SOFT = 1.4 / 66;

let fontPromise: Promise<void> | null = null;

/** Loads the bundled serif once. Falls back to the system Times New Roman if it fails. */
export function loadFont(): Promise<void> {
  if (!fontPromise) {
    const face = new FontFace(FAMILY, `url(${fontUrl})`);
    fontPromise = face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded);
      })
      .catch(() => undefined);
  }
  return fontPromise;
}

export const fontStack = (px: number) => `${px}px ${FAMILY}, "Times New Roman", Times, serif`;
