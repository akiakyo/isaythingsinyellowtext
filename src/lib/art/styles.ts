/** The art styles and color pairs for images made without a photo. */

export const ART_STYLES = [
  { id: 'oil', label: 'Oil' },
  { id: 'paper', label: 'Paper' },
  { id: 'lino', label: 'Linocut' },
  { id: 'thread', label: 'Thread' },
  { id: 'brush', label: 'Dry Brush' },
  { id: 'mosaic', label: 'Mosaic' },
  { id: 'chalk', label: 'Chalk' },
  { id: 'water', label: 'Watercolor' },
  { id: 'halftone', label: 'Halftone' },
  { id: 'engrave', label: 'Engraving' },
] as const;
export type ArtStyle = (typeof ART_STYLES)[number]['id'];
/** null is plain: flat color, no texture. */
export type Coat = ArtStyle | null;

export type ArtColor = 'white' | 'yellow' | 'blue';

export type Rgb = readonly [number, number, number];
export interface Ramp {
  shadow: Rgb;
  dark: Rgb;
  base: Rgb;
  light: Rgb;
}

/** Each color is a small family of shades, so texture never leaves the color itself. */
export const RAMPS: Record<ArtColor, Ramp> = {
  blue: { shadow: [20, 32, 60], dark: [36, 56, 95], base: [48, 71, 113], light: [80, 108, 160] },
  yellow: { shadow: [150, 104, 0], dark: [232, 180, 0], base: [255, 214, 0], light: [255, 234, 110] },
  white: { shadow: [126, 144, 176], dark: [207, 217, 233], base: [243, 246, 250], light: [255, 255, 255] },
};

export const LETTERINGS = [
  { id: 'hand', label: 'Handwritten' },
  { id: 'serif', label: 'Typed' },
] as const;
export type Lettering = (typeof LETTERINGS)[number]['id'];

export type Edge = 'line' | 'soft';

export interface Palette {
  id: string;
  bg: ArtColor;
  text: ArtColor;
  label: string;
  /** Yellow and white are too close to read on each other, so these pairs get a blue outline or a soft blue shadow. */
  edge?: Edge;
}

export const PALETTES: Palette[] = [
  { id: 'blue-yellow', bg: 'blue', text: 'yellow', label: 'Yellow on blue' },
  { id: 'blue-white', bg: 'blue', text: 'white', label: 'White on blue' },
  { id: 'yellow-blue', bg: 'yellow', text: 'blue', label: 'Blue on yellow' },
  { id: 'white-blue', bg: 'white', text: 'blue', label: 'Blue on white' },
  { id: 'white-yellow-soft', bg: 'white', text: 'yellow', label: 'Yellow on white', edge: 'soft' },
  { id: 'white-yellow', bg: 'white', text: 'yellow', label: 'Yellow on white, outlined', edge: 'line' },
  { id: 'yellow-white', bg: 'yellow', text: 'white', label: 'White on yellow, outlined', edge: 'line' },
];
