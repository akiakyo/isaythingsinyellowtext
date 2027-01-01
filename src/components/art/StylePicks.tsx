import type { ReactNode } from 'react';
import { ART_STYLES, type Coat, type Palette } from '../../lib/art/styles';
import { ArtThumb } from './ArtThumb';

interface Props {
  name: string;
  kind: 'background' | 'texture';
  value: Coat;
  palette: Palette;
  onChange: (s: Coat) => void;
  className?: string;
  /** Adds a first choice without any texture, under this name. */
  plain?: string;
  /** Goes before the ten styles. */
  children?: ReactNode;
}

/** The ten art styles as small paintings to choose from. */
export function StylePicks({ name, kind, value, palette, onChange, className = '', plain, children }: Props) {
  const styles = plain ? [{ id: null, label: plain }, ...ART_STYLES] : ART_STYLES;
  return (
    <div className={`picks ${className}`}>
      {children}
      {styles.map((s) => (
        <label key={s.id ?? 'plain'} className="pick">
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
