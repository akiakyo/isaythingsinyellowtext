import { useEffect, useRef, useState } from 'react';
import { renderBackdrop } from '../../lib/art/client';
import type { Coat as Style } from '../../lib/art/styles';
import './styles/backdrop.css';

interface Coat {
  id: number;
  url: string;
}

/** The painted wall behind the site. Picking another style brushes a new coat over the old one. */
export function Backdrop({ style }: { style: Style }) {
  const [coats, setCoats] = useState<Coat[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    let stale = false;
    const first = nextId.current === 0;
    const timer = window.setTimeout(
      async () => {
        try {
          const small = window.matchMedia('(max-width: 640px)').matches;
          const blob = await renderBackdrop(style, small ? 640 : 1200);
          if (stale) return;
          setCoats((old) => [...old, { id: nextId.current++, url: URL.createObjectURL(blob) }]);
        } catch {
          // plain blue is fine
        }
      },
      first ? 0 : 500,
    );
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [style]);

  // once a coat has dried, everything under it can go
  const dried = (id: number) =>
    setCoats((all) =>
      all.filter((c) => {
        if (c.id >= id) return true;
        URL.revokeObjectURL(c.url);
        return false;
      }),
    );

  return (
    <div className="backdrop" aria-hidden="true">
      {coats.map((c) => (
        <div
          key={c.id}
          className="backdrop-coat"
          style={{ backgroundImage: `url(${c.url})` }}
          onAnimationEnd={() => dried(c.id)}
        />
      ))}
    </div>
  );
}
