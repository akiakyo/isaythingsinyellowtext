import {
  ART_STYLES,
  LETTERINGS,
  PALETTES,
  RAMPS,
  type ArtColor,
  type ArtStyle,
  type Lettering,
  type Palette,
} from '../../lib/art/styles';
import { ArtThumb } from './ArtThumb';
import './styles/art-controls.css';

export type Texture = ArtStyle | 'match';

interface Props {
  palette: Palette;
  background: ArtStyle;
  texture: Texture;
  lettering: Lettering;
  /** What the texture goes on. */
  textureLabel: string;
  onPalette: (p: Palette) => void;
  onBackground: (s: ArtStyle) => void;
  onTexture: (t: Texture) => void;
  onLettering: (l: Lettering) => void;
}

const css = (c: ArtColor) => `rgb(${RAMPS[c].base.join()})`;

export function ArtControls(props: Props) {
  const { palette, background, texture, lettering, onPalette, onBackground, onTexture, onLettering } = props;
  return (
    <>
      <fieldset className="field">
        <legend className="label">Lettering</legend>
        <div className="chips">
          {LETTERINGS.map((l) => (
            <label key={l.id} className={`chip lettering-${l.id}`}>
              <input
                type="radio"
                name="lettering"
                className="sr-only"
                checked={lettering === l.id}
                onChange={() => onLettering(l.id)}
              />
              <span>{l.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend className="label">Colors</legend>
        <div className="picks picks-colors">
          {PALETTES.map((p) => (
            <label key={p.id} className="pick" title={p.label}>
              <input
                type="radio"
                name="palette"
                className="sr-only"
                checked={palette.id === p.id}
                onChange={() => onPalette(p)}
                aria-label={p.label}
              />
              <span
                className={`pick-art pick-color${p.edge ? ` has-${p.edge}` : ''}`}
                style={{ background: css(p.bg), color: css(p.text) }}
                aria-hidden="true"
              >
                Aa
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend className="label">Background</legend>
        <div className="picks">
          {ART_STYLES.map((s) => (
            <label key={s.id} className="pick">
              <input
                type="radio"
                name="background"
                className="sr-only"
                checked={background === s.id}
                onChange={() => onBackground(s.id)}
              />
              <span className="pick-art">
                <ArtThumb kind="background" style={s.id} palette={palette} />
              </span>
              <span className="pick-name">{s.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend className="label">{props.textureLabel}</legend>
        <label className="toggle">
          <input
            type="checkbox"
            checked={texture === 'match'}
            onChange={(e) => onTexture(e.target.checked ? 'match' : background)}
          />
          <span>Match the background</span>
        </label>
        <div className="picks">
          {ART_STYLES.map((s) => (
            <label key={s.id} className="pick">
              <input
                type="radio"
                name="texture"
                className="sr-only"
                checked={(texture === 'match' ? background : texture) === s.id}
                onChange={() => onTexture(s.id)}
              />
              <span className="pick-art">
                <ArtThumb kind="texture" style={s.id} palette={palette} />
              </span>
              <span className="pick-name">{s.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
