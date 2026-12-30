import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import logo from './assets/logo.png';
import { loadFont, renderCaption, type FixedPlacement, type Placement } from './lib/render';
import { canCopyImage, copyImage, inClaudeArtifact, prepareSave, saveImage } from './lib/save';
import { ConvoEditor, newRow, type Row } from './components/convo/ConvoEditor';
import { ArtControls, type Texture } from './components/art/ArtControls';
import { PhotoTexture } from './components/photo/PhotoTexture';
import { Backdrop } from './components/shared/Backdrop';
import { artHeight, HD_SIZE, PREVIEW_SIZE, renderArt, renderConvo } from './lib/art/client';
import type { Message } from './lib/art/convo';
import { PALETTES, type ArtStyle, type Lettering } from './lib/art/styles';
import { blobFromSrc, imageSrcFrom, PasteError, readClipboardImage } from './lib/input/clipboard';

const PLACEMENTS: { id: Placement; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'center', label: 'Center' },
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

const LABEL: Record<FixedPlacement, string> = {
  center: 'center',
  'top-left': 'top left',
  'top-right': 'top right',
  'bottom-left': 'bottom left',
  'bottom-right': 'bottom right',
};

function fileName(text: string, type: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `isaythingsinyellowtext${slug ? `-${slug}` : ''}.${type === 'image/png' ? 'png' : 'jpg'}`;
}

/** Stagger delay for the one-shot entrance animations in index.css. */
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

type Mode = 'photo' | 'art' | 'convo';
const MODES: { id: Mode; label: string }[] = [
  { id: 'photo', label: 'Your Photo' },
  { id: 'art', label: 'Art Background' },
  { id: 'convo', label: 'Convo' },
];

/** Shown until there is something of yours to show. It can't be saved. */
const EXAMPLE = 'your yellow text here';
const EXAMPLE_SIZE = 720;
const EXAMPLE_CONVO: Message[] = [
  { side: 'them', text: 'goodmorning' },
  { side: 'them', text: 'kumain ka na?' },
  { side: 'me', text: 'hindi pa' },
  { side: 'them', text: 'kain na please' },
];
const NAME = ['i', 'say', 'things', 'in', 'yellow', 'text'];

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
  const canCopy = useMemo(() => canCopyImage(), []);

  const [mode, setMode] = useState<Mode>('photo');
  const [palette, setPalette] = useState(PALETTES[0]);
  const [background, setBackground] = useState<ArtStyle>('oil');
  const [texture, setTexture] = useState<Texture>('match');
  // what the words on a photo are made of; null is the plain yellow
  const [photoTexture, setPhotoTexture] = useState<ArtStyle | null>(null);
  const [lettering, setLettering] = useState<Lettering>('hand');
  const [working, setWorking] = useState<'save' | 'copy' | null>(null);
  // changes when a different picture (not just different words) is ready, which replays the painting-in
  const [paintKey, setPaintKey] = useState('');
  const [needsWords, setNeedsWords] = useState(false);
  const caption = useRef<HTMLTextAreaElement>(null);
  const lastRender = useRef<Promise<unknown>>(Promise.resolve());
  const finalRef = useRef<{ input: unknown; hd: boolean; text: string; blob: Promise<Blob> } | null>(null);

  const [rows, setRows] = useState<Row[]>(() => [newRow('them'), newRow('me')]);
  // how tall the painted picture is when it is 1080 wide
  const [tall, setTall] = useState(artHeight(PREVIEW_SIZE));

  const isConvo = mode === 'convo';
  /** Anything painted here, with or without bubbles. */
  const isArt = mode !== 'photo';
  // what you typed, as one string, so it is easy to tell when it changes
  const said = useMemo(
    () => JSON.stringify(rows.filter((r) => r.text.trim()).map(({ side, text }) => ({ side, text }))),
    [rows],
  );
  const words = isConvo ? (said === '[]' ? '' : said) : text;
  const editing = isArt || !!bitmap;
  const spot: FixedPlacement = placement === 'auto' ? 'center' : placement;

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
        setMode('photo');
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

  const artInput = useCallback(
    (words: string) => ({
      text: words,
      placement: spot,
      palette,
      background,
      texture: texture === 'match' ? background : texture,
      lettering,
    }),
    [spot, palette, background, texture, lettering],
  );

  const paintArt = useCallback(
    async (typed: string, size: number, lossless: boolean) => {
      if (isConvo) {
        const messages: Message[] = typed ? JSON.parse(typed) : EXAMPLE_CONVO;
        return renderConvo({ ...artInput(''), messages }, size, lossless);
      }
      const blob = await renderArt(artInput(typed.trim() ? typed : EXAMPLE), size, lossless);
      return { blob, height: artHeight(PREVIEW_SIZE) };
    },
    [isConvo, artInput],
  );

  // Re-render whenever something changes
  useEffect(() => {
    const run = ++runRef.current;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      // one at a time, so fast typing never piles up paintings nobody will see
      await lastRender.current.catch(() => undefined);
      if (run !== runRef.current) return;
      const photo = !isArt && bitmap;
      const job = photo
        ? renderCaption({ bitmap: photo, text: words, placement, cropPos, hd, shuffle, texture: photoTexture })
        : isArt
          ? paintArt(words, PREVIEW_SIZE, false)
          : renderArt({ ...artInput(EXAMPLE), placement: 'center', lettering: 'serif', square: true }, EXAMPLE_SIZE);
      lastRender.current = job;
      try {
        const out = await job;
        if (run !== runRef.current) return;
        const blob = out instanceof Blob ? out : out.blob;
        const url = URL.createObjectURL(blob);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        blobRef.current = blob;
        setResultUrl(url);
        setChosen('placement' in out ? out.placement : null);
        setSize('placement' in out ? out.size : hd ? HD_SIZE : PREVIEW_SIZE);
        if ('height' in out) setTall(out.height);
        setPaintKey(photo ? `photo-${photoKey}` : [isConvo, palette.id, background, texture, lettering].join());
        setError(null);
      } catch {
        if (run === runRef.current) setError("Couldn't make the image. Try again, or pick another photo or style.");
      } finally {
        if (run === runRef.current) setBusy(false);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isArt, isConvo, paintArt, bitmap, photoKey, words, placement, cropPos, hd, shuffle, photoTexture, artInput, palette, background, texture, lettering]);

  // Free memory if the page is closed
  useEffect(() => {
    const onHide = () => {
      bitmapRef.current?.close();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  /** The art again, bigger and lossless. Painted once per picture, then shared by Save and Copy. */
  const paintFinal = useCallback((): Promise<Blob> => {
    const ready = finalRef.current;
    if (ready && ready.input === paintArt && ready.hd === hd && ready.text === words) return ready.blob;
    const at = (size: number) => paintArt(words, size, true).then((o) => o.blob);
    const small = () => at(PREVIEW_SIZE);
    // falls back to the smaller size if the device runs out of memory
    const blob = hd ? at(HD_SIZE).catch(small) : small();
    const entry = { input: paintArt, hd, text: words, blob };
    finalRef.current = entry;
    blob.catch(() => {
      if (finalRef.current === entry) finalRef.current = null;
    });
    return blob;
  }, [paintArt, hd, words]);

  // computers get it ready during a pause, so Save and Copy answer right away; phones wait for the tap
  useEffect(() => {
    if (!isArt || !words.trim() || busy || !window.matchMedia('(pointer: fine)').matches) return;
    const timer = window.setTimeout(() => void paintFinal().catch(() => undefined), 900);
    return () => window.clearTimeout(timer);
  }, [isArt, words, busy, paintFinal]);

  const title = isConvo ? `convo ${rows.find((r) => r.text.trim())?.text ?? ''}` : text;

  /** Your photo with its caption, at full detail. */
  const photoFinal = (lossless: boolean) =>
    renderCaption({ bitmap: bitmap!, text, placement, cropPos, hd, shuffle, texture: photoTexture, fine: true, lossless }).then(
      (o) => o.blob,
    );

  /** Art without words has nothing of yours in it yet, so point at the caption instead. */
  const hasWords = () => {
    if (!isArt || words.trim()) return true;
    setNeedsWords(true);
    if (isConvo) document.querySelector<HTMLInputElement>('.convo-input')?.focus();
    else caption.current?.focus();
    return false;
  };

  const save = async () => {
    if (!blobRef.current || !hasWords()) return;
    setError(null);
    setNotice(null);
    setWorking('save');
    try {
      const blob = isArt ? await paintFinal() : photoTexture && text.trim() ? await photoFinal(false) : blobRef.current;
      const outcome = await saveImage(blob, fileName(title, blob.type));
      if (outcome === 'saved') {
        if (isArt) setNotice('Saved.');
        else clearAll('Saved. Your photo has been removed from this page.');
      } else if (outcome === 'unavailable')
        setError('Saving is not available here. Long-press or right-click the preview to save it.');
    } catch {
      setError("Couldn't save the image. Try again.");
    } finally {
      setWorking(null);
    }
  };

  // copying keeps everything on the page, so the caption can still be tweaked and copied again
  const copy = async () => {
    if (!blobRef.current || !hasWords()) return;
    setError(null);
    setNotice(null);
    setWorking('copy');
    // handed over as a promise, because browsers want the clipboard asked for right at the tap
    const full = isArt ? paintFinal() : photoFinal(true);
    const ok = await copyImage(full);
    setWorking(null);
    if (ok) {
      setCopied(true);
      // the real size of what was copied, since a phone low on memory falls back to a smaller one
      const { width, height } = await createImageBitmap(await full);
      setNotice(`Copied at ${width} × ${height}. Paste it into Facebook with Ctrl+V, or long-press and Paste.`);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Couldn't copy the image here. Use Save Image instead.");
    }
  };

  const share = async () => {
    const blob = blobRef.current;
    if (!blob || !hasWords()) return;
    // the preview, because phones only allow sharing for a moment after the tap
    const file = new File([blob], fileName(title, blob.type), { type: blob.type });
    try {
      await navigator.share({ files: [file] });
      if (isArt) setNotice('Shared.');
      else clearAll('Shared. Your photo has been removed from this page.');
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') setError('Sharing failed. Try Save Image instead.');
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void loadFile(e.dataTransfer.files?.[0]);
  };

  const waiting = busy || working !== null;
  const messages = (
    <>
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
    </>
  );

  return (
    <>
      <Backdrop style={background} />
      <div
        className="page"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <header className="top">
          <img src={logo} alt="" className="logo" width={56} height={56} />
          <h1 className="brand" aria-label={NAME.join('')}>
            {NAME.map((w, i) => (
              <span key={w} className={`brand-word${w === 'yellow' ? ' is-yellow' : ''}`} style={delay(120 + i * 70)} aria-hidden="true">
                {w}
              </span>
            ))}
          </h1>
        </header>

        <main className="column">
          <div className="modes" role="radiogroup" aria-label="What goes behind your words">
            {MODES.map((m) => (
              <label key={m.id} className="mode">
                <input
                  type="radio"
                  name="mode"
                  className="sr-only"
                  checked={mode === m.id}
                  onChange={() => {
                    setMode(m.id);
                    setNotice(null);
                    setError(null);
                    setNeedsWords(false);
                  }}
                />
                <span>{m.label}</span>
              </label>
            ))}
          </div>

          <section className={`preview${editing ? ' is-editing' : ''}`} aria-label="Preview">
            <div
              style={isArt ? { aspectRatio: `1080 / ${tall}` } : undefined}
              className={`frame${waiting ? ' is-busy' : ''}${dragging ? ' is-drag' : ''}`}>
              {resultUrl && (
                <img
                  key={paintKey}
                  className="paint-in"
                  src={resultUrl}
                  alt={
                    !editing || !words.trim()
                      ? `Example: ${isConvo ? 'a short convo in chat bubbles' : EXAMPLE}`
                      : isConvo
                        ? `Preview: ${rows.filter((r) => r.text.trim()).map((r) => `${r.side === 'me' ? 'You' : 'Them'}: ${r.text}`).join('. ')}`
                        : `Preview: ${text}`
                  }
                />
              )}
            </div>
            {resultUrl && (
              <p className="meta">{editing && (!isArt || words.trim()) ? `${size} × ${isArt ? Math.round((size * tall) / PREVIEW_SIZE) : size}` : 'Example'}</p>
            )}
          </section>

          {!editing ? (
            <section className="start" aria-label="Add a photo">
              <input
                ref={fileInput}
                id="photo"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void loadFile(e.target.files?.[0])}
              />
              <label htmlFor="photo" className="btn primary">
                Choose Photo
              </label>
              <button type="button" className="btn" onClick={() => void pasteButton()}>
                Paste Image
              </button>
              {messages}
              <p className="hint">You can also drop a photo anywhere on this page.</p>
            </section>
          ) : (
            <section className="controls" aria-label="Make your image">
              {isConvo ? (
                <ConvoEditor
                  rows={rows}
                  needsWords={needsWords}
                  onChange={(next) => {
                    setRows(next);
                    setNeedsWords(false);
                  }}
                />
              ) : (
              <div className="field">
                <label htmlFor="caption" className="label">
                  Caption
                </label>
                <textarea
                  ref={caption}
                  id="caption"
                  className="caption"
                  rows={3}
                  value={text}
                  placeholder="type what you wanna say…"
                  aria-invalid={needsWords}
                  aria-describedby="caption-help"
                  onChange={(e) => {
                    setText(e.target.value);
                    setNeedsWords(false);
                  }}
                />
                <p id="caption-help" className={needsWords ? 'field-error' : 'hint'} role={needsWords ? 'alert' : undefined}>
                  {needsWords
                    ? 'Type your words first, then save or copy.'
                    : 'Long text goes to a new line on its own. Press Enter to break it yourself.'}
                </p>
              </div>
              )}

              {isArt && (
                <ArtControls
                  palette={palette}
                  background={background}
                  texture={texture}
                  lettering={lettering}
                  textureLabel={isConvo ? 'Your bubbles' : 'Text texture'}
                  onPalette={setPalette}
                  onBackground={setBackground}
                  onTexture={setTexture}
                  onLettering={setLettering}
                />
              )}

              {!isArt && <PhotoTexture value={photoTexture} onChange={setPhotoTexture} />}

              {!isConvo && (
              <fieldset className="field">
                <legend className="label">Text position</legend>
                <div className="chips">
                  {PLACEMENTS.filter((p) => !isArt || p.id !== 'auto').map((p) => (
                    <label key={p.id} className="chip">
                      <input
                        type="radio"
                        name="placement"
                        className="sr-only"
                        checked={(isArt ? spot : placement) === p.id}
                        onChange={() => {
                          setPlacement(p.id);
                          setShuffle(0);
                        }}
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
                {!isArt && placement === 'auto' && (
                  <div className="auto-row">
                    <span className="hint">
                      {chosen && text.trim() ? `Picked: ${LABEL[chosen]}` : 'Picks the darkest, calmest spot.'}
                    </span>
                    {text.trim() && (
                      <button type="button" className="link" onClick={() => setShuffle((n) => n + 1)}>
                        Try Another Spot
                      </button>
                    )}
                  </div>
                )}
              </fieldset>
              )}

              {!isArt && isPortraitOrLandscape && (
                <div className="field">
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

              <label className="toggle">
                <input type="checkbox" checked={hd} onChange={(e) => setHd(e.target.checked)} />
                <span>{isArt ? `Save and copy at ${HD_SIZE} × ${(HD_SIZE * tall) / PREVIEW_SIZE}` : 'Export at 1080 × 1080 or bigger'}</span>
              </label>

              <div className="actions">
                <button type="button" className="btn primary" onClick={() => void save()} disabled={!resultUrl || waiting} aria-busy={waiting}>
                  {working === 'save' ? 'Saving…' : 'Save Image'}
                </button>
                {canCopy && (
                  <button type="button" className="btn" onClick={() => void copy()} disabled={!resultUrl || waiting} aria-busy={waiting}>
                    {working === 'copy' ? 'Copying…' : copied ? 'Copied!' : 'Copy Image'}
                  </button>
                )}
                {canShare && (
                  <button type="button" className="btn" onClick={() => void share()} disabled={!resultUrl || waiting} aria-busy={waiting}>
                    Share
                  </button>
                )}
              </div>
              {messages}
              {!isArt && (
                <button type="button" className="link start-over" onClick={() => clearAll(null)}>
                  Remove Photo
                </button>
              )}
            </section>
          )}

          <p className="privacy">
            {isArt
              ? 'Everything is painted on your device. Your words are never uploaded.'
              : 'Your photo stays on your device. It is never uploaded, and it is removed when you save, share or tap Remove Photo.'}
          </p>
        </main>
      </div>
    </>
  );
}
