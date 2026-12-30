import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { Message, Side } from '../../lib/art/convo';
import './styles/convo-editor.css';

export interface Row extends Message {
  id: number;
}

/** More than this and the letters get too small to read on a phone. */
const MOST = 12;

let nextId = 0;
export const newRow = (side: Side): Row => ({ id: nextId++, side, text: '' });

interface Props {
  rows: Row[];
  needsWords: boolean;
  onChange: (rows: Row[]) => void;
}

export function ConvoEditor({ rows, needsWords, onChange }: Props) {
  const inputs = useRef(new Map<number, HTMLInputElement>());
  const focusNext = useRef<number | null>(null);

  useEffect(() => {
    if (focusNext.current === null) return;
    inputs.current.get(focusNext.current)?.focus();
    focusNext.current = null;
  }, [rows]);

  const add = (side: Side, after = rows.length - 1) => {
    if (rows.length >= MOST) return;
    const row = newRow(side);
    focusNext.current = row.id;
    onChange([...rows.slice(0, after + 1), row, ...rows.slice(after + 1)]);
  };

  const remove = (i: number) => {
    focusNext.current = (rows[i - 1] ?? rows[i + 1])?.id ?? null;
    onChange(rows.filter((_, k) => k !== i));
  };

  const change = (i: number, part: Partial<Message>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...part } : r)));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      add(rows[i].side, i);
    } else if (e.key === 'Backspace' && !rows[i].text && rows.length > 1) {
      e.preventDefault();
      remove(i);
    }
  };

  return (
    <fieldset className="field">
      <legend className="label">Messages</legend>
      <ol className="convo">
        {rows.map((row, i) => {
          const who = row.side === 'me' ? 'You' : 'Them';
          return (
            <li key={row.id} className={`convo-row is-${row.side}`}>
              <input
                ref={(el) => {
                  if (el) inputs.current.set(row.id, el);
                  else inputs.current.delete(row.id);
                }}
                type="text"
                className="convo-input"
                value={row.text}
                maxLength={200}
                enterKeyHint="next"
                autoComplete="off"
                placeholder={row.side === 'me' ? 'your message…' : 'their message…'}
                aria-label={`Message ${i + 1}, ${who}`}
                aria-invalid={needsWords && i === 0}
                onChange={(e) => change(i, { text: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
              <button
                type="button"
                className="convo-tool"
                aria-label={`Switch message ${i + 1} to ${row.side === 'me' ? 'them' : 'you'}`}
                title="Switch sides"
                onClick={() => change(i, { side: row.side === 'me' ? 'them' : 'me' })}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
                </svg>
              </button>
              <button
                type="button"
                className="convo-tool"
                aria-label={`Remove message ${i + 1}`}
                title="Remove"
                disabled={rows.length === 1}
                onClick={() => remove(i)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          );
        })}
      </ol>
      {needsWords && (
        <p className="field-error" role="alert">
          Type a message first, then save or copy.
        </p>
      )}
      {rows.length < MOST ? (
        <div className="convo-add">
          <button type="button" className="btn" onClick={() => add('them')}>
            Add Theirs
          </button>
          <button type="button" className="btn" onClick={() => add('me')}>
            Add Yours
          </button>
        </div>
      ) : (
        <p className="hint">That's the most that stays readable: {MOST} messages.</p>
      )}
    </fieldset>
  );
}
