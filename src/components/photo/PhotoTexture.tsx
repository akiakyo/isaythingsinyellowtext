import { PALETTES, type ArtStyle } from '../../lib/art/styles';
import { StylePicks } from '../art/StylePicks';
import '../art/styles/art-controls.css';

interface Props {
  /** null is the plain yellow text. */
  value: ArtStyle | null;
  onChange: (t: ArtStyle | null) => void;
}

/** What the yellow words on a photo are made of. */
export function PhotoTexture({ value, onChange }: Props) {
  return (
    <fieldset className="field">
      <legend className="label">Text texture</legend>
      <StylePicks name="photo-texture" kind="texture" value={value} palette={PALETTES[0]} onChange={onChange} className="picks-eleven">
        <label className="pick">
          <input type="radio" name="photo-texture" className="sr-only" checked={value === null} onChange={() => onChange(null)} />
          <span className="pick-art pick-classic" aria-hidden="true">
            a
          </span>
          <span className="pick-name">Classic</span>
        </label>
      </StylePicks>
    </fieldset>
  );
}
