import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import logo from './assets/logo.png';
import { loadFont, renderCaption, type FixedPlacement, type Placement } from './lib/render';
import { canCopyImage, copyImage, inClaudeArtifact, prepareSave, saveImage } from './lib/save';
import { blobFromSrc, imageSrcFrom, PasteError, readClipboardImage } from './lib/input/clipboard';

const PLACEMENTS: { id: Placement; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'center', label: 'Center' },
  { id: 'top-left', label: 'Top left' },
  { id: 'top-right', label: 'Top right' },
  { id: 'bottom-left', label: 'Bottom left' },
  { id: 'bottom-right', label: 'Bottom right' },
];

const LABEL: Record<FixedPlacement, string> = {
  center: 'center',
  'top-left': 'top left',
  'top-right': 'top right',
  'bottom-left': 'bottom left',
  'bottom-right': 'bottom right',
};

function fileName(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `isaythingsinyellowtext${slug ? `-${slug}` : ''}.jpg`;
}

/** Stagger delay for the one-shot entrance animations in index.css. */
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

const EMPTY_WORDS = 'your yellow text here'.split(' ');

function useCanShareFiles(): boolean {
  return useMemo(() => {
    try {
      const probe = new File([new Blob(['x'], { type: 'image/jpeg' })], 'x.jpg', { type: 'image/jpeg' });
      if (inClaudeArtifact()) return false;
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }, []);
}

export default function App() {
  // The photo only ever lives here, in memory. It is never uploaded or stored.
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [text, setText] = useState('');
  const [placement, setPlacement] = useState<Placement>('auto');
  const [shuffle, setShuffle] = useState(0);
  const [cropPos, setCropPos] = useState(0.5);
  const [hd, setHd] = useState(true);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [chosen, setChosen] = useState<FixedPlacement | null>(null);
  const [size, setSize] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // bumps on every new photo so the preview fades in once per photo, not on every re-render while typing
  const [photoKey, setPhotoKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const canCopy = useMemo(canCopyImage, []);

  const bitmapRef = useRef<ImageBitmap | null>(null);
  const urlRef = useRef<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const runRef = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const canShare = useCanShareFiles();

  useEffect(() => {
    void loadFont();
    prepareSave();
  }, []);

  const isPortraitOrLandscape = bitmap ? bitmap.width !== bitmap.height : false;

  const dropResult = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    blobRef.current = null;
    setResultUrl(null);
    setChosen(null);
  }, []);

  /** Removes the photo and the result from the page. */
  const clearAll = useCallback(
    (message: string | null) => {
      runRef.current++;
      bitmapRef.current?.close();
      bitmapRef.current = null;
      setBitmap(null);
      dropResult();
      setText('');
      setShuffle(0);
      setCropPos(0.5);
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
      setNotice(message);
    },
    [dropResult],
  );

  const loadFile = useCallback(
    async (file: Blob | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setError('That file is not an image.');
        return;
      }
      setError(null);
      setNotice(null);
      try {
        const bmp = await createImageBitmap(file);
        bitmapRef.current?.close();
        bitmapRef.current = bmp;
        dropResult();
        setShuffle(0);
        setCropPos(0.5);
        setBitmap(bmp);
        setPhotoKey((k) => k + 1);
      } catch {
        setError("Couldn't open that image. Try a JPG or PNG.");
      } finally {
        // never keep the file around after it is decoded
        if (fileInput.current) fileInput.current.value = '';
      }
    },
    [dropResult],
  );

  const loadFromSrc = useCallback(
    async (src: string) => {
      setError(null);
      try {
        await loadFile(await blobFromSrc(src));
      } catch (e) {
        setError(e instanceof PasteError ? e.message : "Couldn't paste that image.");
      }
    },
    [loadFile],
  );

  // Paste an image from the clipboard (Ctrl+V / ⌘V anywhere on the page)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const data = e.clipboardData;
      const item = Array.from(data?.items ?? []).find((i) => i.type.startsWith('image/'));
      if (item) {
        e.preventDefault();
        void loadFile(item.getAsFile());
        return;
      }
      // a pasted link or HTML is only treated as an image outside text fields,
      // so pasting a link into the caption still types it
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable]')) return;
      const src = imageSrcFrom(data?.getData('text/html') ?? '', data?.getData('text/plain') ?? '');
      if (src) {
        e.preventDefault();
        void loadFromSrc(src);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile, loadFromSrc]);

  const pasteButton = async () => {
    setError(null);
    try {
      await loadFile(await readClipboardImage());
    } catch (e) {
      setError(e instanceof PasteError ? e.message : "Couldn't paste that image.");
    }
  };

  // Re-render whenever something changes
  useEffect(() => {
    if (!bitmap) return;
    const run = ++runRef.current;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const out = await renderCaption({ bitmap, text, placement, cropPos, hd, shuffle });
        if (run !== runRef.current) return;
        const url = URL.createObjectURL(out.blob);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        blobRef.current = out.blob;
        setResultUrl(url);
        setChosen(out.placement);
        setSize(out.size);
        setError(null);
      } catch {
        if (run === runRef.current) setError('Something went wrong while making the image.');
      } finally {
        if (run === runRef.current) setBusy(false);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [bitmap, text, placement, cropPos, hd, shuffle]);

  // Free memory if the page is closed
  useEffect(() => {
    const onHide = () => {
      bitmapRef.current?.close();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  const save = async () => {
    const blob = blobRef.current;
    if (!blob) return;
    const outcome = await saveImage(blob, fileName(text));
    if (outcome === 'saved') clearAll('Saved. Your photo has been removed from this page.');
    else if (outcome === 'unavailable')
      setError('Saving is not available here. Long-press or right-click the preview to save it.');
  };

  // copying keeps the photo on the page, so the caption can still be tweaked and copied again
  const copy = async () => {
    const blob = blobRef.current;
    if (!blob) return;
    setError(null);
    if (await copyImage(blob)) {
      setCopied(true);
      setNotice('Copied. Paste it into Facebook with Ctrl+V, or long-press and Paste.');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Couldn't copy the image here. Use Save Image instead.");
    }
  };

  const share = async () => {
    const blob = blobRef.current;
    if (!blob) return;
    const file = new File([blob], fileName(text), { type: 'image/jpeg' });
    try {
      await navigator.share({ files: [file] });
      clearAll('Shared. Your photo has been removed from this page.');
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') setError('Sharing failed. Try Save instead.');
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void loadFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="page">
      <header className="top fade-down">
        <img src={logo} alt="" className="logo" width={40} height={40} />
        <h1 className="brand">isaythingsinyellowtext</h1>
      </header>

      <main className="layout">
        <section className="controls fade-up" style={delay(80)} aria-label="Make your image">
          {!bitmap ? (
            <>
            <label
              className={`drop fade-up${dragging ? ' is-drag' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void loadFile(e.target.files?.[0])}
              />
              <span className="drop-title">Choose a photo</span>
              <span className="drop-sub">or drop / paste it here</span>
            </label>
            <button type="button" className="btn fade-up" style={delay(60)} onClick={() => void pasteButton()}>
              Paste Image
            </button>
            </>
          ) : (
            <>
              <div className="field fade-up" style={delay(0)}>
                <label htmlFor="caption" className="label">
                  Caption
                </label>
                <textarea
                  id="caption"
                  className="caption"
                  rows={3}
                  value={text}
                  placeholder="type what you wanna say…"
                  onChange={(e) => setText(e.target.value)}
                  autoFocus
                />
                <p className="hint">Long text goes to a new line on its own. Press Enter to break it yourself.</p>
              </div>

              <div className="field fade-up" style={delay(60)}>
                <span className="label" id="place-label">
                  Text position
                </span>
                <div className="chips" role="radiogroup" aria-labelledby="place-label">
                  {PLACEMENTS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={placement === p.id}
                      className={`chip${placement === p.id ? ' is-on' : ''}`}
                      onClick={() => {
                        setPlacement(p.id);
                        setShuffle(0);
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {placement === 'auto' && (
                  <div className="auto-row fade-in">
                    <span className="hint">
                      {chosen && text.trim() ? `Picked: ${LABEL[chosen]}` : 'Picks the darkest, calmest spot.'}
                    </span>
                    <button
                      type="button"
                      className="link"
                      onClick={() => setShuffle((n) => n + 1)}
                      disabled={!text.trim()}
                    >
                      Try another spot
                    </button>
                  </div>
                )}
              </div>

              {isPortraitOrLandscape && (
                <div className="field fade-up" style={delay(120)}>
                  <label htmlFor="crop" className="label">
                    Crop position
                  </label>
                  <input
                    id="crop"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={cropPos}
                    onChange={(e) => setCropPos(Number(e.target.value))}
                  />
                </div>
              )}

              <label className="toggle fade-up" style={delay(180)}>
                <input type="checkbox" checked={hd} onChange={(e) => setHd(e.target.checked)} />
                <span>Export at 1080 × 1080 or bigger</span>
              </label>

              <div className="actions fade-up" style={delay(240)}>
                <button type="button" className="btn primary" onClick={() => void save()} disabled={!resultUrl || busy}>
                  Save Image
                </button>
                {canCopy && (
                  <button type="button" className="btn" onClick={() => void copy()} disabled={!resultUrl || busy}>
                    {copied ? 'Copied!' : 'Copy Image'}
                  </button>
                )}
                {canShare && (
                  <button type="button" className="btn" onClick={() => void share()} disabled={!resultUrl || busy}>
                    Share
                  </button>
                )}
                <button type="button" className="btn ghost" onClick={() => clearAll(null)}>
                  Generate again
                </button>
              </div>
            </>
          )}

          <p className="privacy">
            Your photo stays on your device. It is never uploaded or saved, and it is removed when you save,
            share or tap Generate again.
          </p>
          {notice && (
            <p key={notice} className="notice pop-in" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p key={error} className="error pop-in" role="alert">
              {error}
            </p>
          )}
        </section>

        <section className="preview fade-up" style={delay(160)} aria-label="Preview">
          <div className={`frame${busy ? ' is-busy' : ''}`}>
            {resultUrl ? (
              <img key={photoKey} className="photo-in" src={resultUrl} alt={text ? `Preview: ${text}` : 'Preview'} />
            ) : (
              <div className="empty fade-in">
                <span className="empty-text" aria-label="your yellow text here">
                  {EMPTY_WORDS.map((w, i) => (
                    <span key={i} className="word" style={delay(320 + i * 140)} aria-hidden="true">
                      {w}
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
          {resultUrl && size > 0 && <p className="meta fade-in">{size} × {size}</p>}
        </section>
      </main>
    </div>
  );
}
