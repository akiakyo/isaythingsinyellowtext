import {
  LETTERINGS,
  PALETTES,
  RAMPS,
  type ArtColor,
  type Coat,
  type Lettering,
  type Palette,
} from '../../lib/art/styles';
import { StylePicks } from './StylePicks';
import './styles/art-controls.css';

export type Texture = Coat | 'match';

interface Props {
  palette: Palette;
  background: Coat;
  texture: Texture;
  lettering: Lettering;
  /** What the texture goes on. */
  textureLabel: string;
  onPalette: (p: Palette) => void;
  onBackground: (s: Coat) => void;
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
        <StylePicks
          name="background"
          kind="background"
          value={background}
          palette={palette}
          onChange={onBackground}
          plain="Plain"
          className="picks-eleven"
        />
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
        <StylePicks
          name="texture"
          kind="texture"
          value={texture === 'match' ? background : texture}
          palette={palette}
          onChange={onTexture}
          plain="Classic"
          className="picks-eleven"
        />
      </fieldset>
    </>
  );
}
