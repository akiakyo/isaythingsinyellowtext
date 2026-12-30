import type { ReactNode } from 'react';
import { ART_STYLES, type ArtStyle, type Palette } from '../../lib/art/styles';
import { ArtThumb } from './ArtThumb';

interface Props {
  name: string;
  kind: 'background' | 'texture';
  value: ArtStyle | null;
  palette: Palette;
  onChange: (s: ArtStyle) => void;
  className?: string;
  /** Goes before the ten styles. */
  children?: ReactNode;
}

/** The ten art styles as small paintings to choose from. */
export function StylePicks({ name, kind, value, palette, onChange, className = '', children }: Props) {
  return (
    <div className={`picks ${className}`}>
      {children}
      {ART_STYLES.map((s) => (
        <label key={s.id} className="pick">
          <input type="radio" name={name} className="sr-only" checked={value === s.id} onChange={() => onChange(s.id)} />
          <span className="pick-art">
            <ArtThumb kind={kind} style={s.id} palette={palette} />
          </span>
          <span className="pick-name">{s.label}</span>
        </label>
      ))}
    </div>
  );
}
