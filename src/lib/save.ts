/**
 * Saving the finished image.
 *
 * On a normal website this is a plain browser download.
 * When the page runs as a Claude artifact, browser downloads are blocked by the
 * sandbox, so it goes through the artifact's `downloads` capability instead.
 */

interface DownloadsNs {
  save(req: { filename: string; data: Blob }): Promise<{ status: 'saved' | 'delivered' }>;
}
interface ClaudeHost {
  use(name: 'downloads'): Promise<DownloadsNs | null>;
}

const host = (): ClaudeHost | undefined => (window as unknown as { claude?: ClaudeHost }).claude;

/** True when running inside a Claude artifact. */
export const inClaudeArtifact = (): boolean => typeof host()?.use === 'function';

let downloadsPromise: Promise<DownloadsNs | null> | null = null;
/** Resolve the downloads capability early so a click can use it right away. */
export function prepareSave(): void {
  const h = host();
  if (h && !downloadsPromise) downloadsPromise = h.use('downloads').catch(() => null);
}

export type SaveOutcome = 'saved' | 'cancelled' | 'unavailable';

export async function saveImage(blob: Blob, filename: string): Promise<SaveOutcome> {
  if (inClaudeArtifact()) {
    prepareSave();
    const downloads = await downloadsPromise;
    if (!downloads) return 'unavailable';
    try {
      await downloads.save({ filename, data: blob });
      return 'saved';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      return code === 'declined' || code === 'rate_limited' ? 'cancelled' : 'unavailable';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}

/** True when this browser can put an image on the clipboard. */
export const canCopyImage = (): boolean =>
  typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

/** Browsers only accept PNG images on the clipboard, so anything else is redrawn as one. */
async function toPng(source: Blob | Promise<Blob>): Promise<Blob> {
  const blob = await source;
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'),
    );
  } finally {
    bmp.close();
  }
}

/**
 * Copies the finished image so it can be pasted into Facebook, Messenger and so on.
 * The PNG is handed over as a promise so Safari still counts it as part of the tap.
 */
export async function copyImage(blob: Blob | Promise<Blob>): Promise<boolean> {
  if (!canCopyImage()) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(blob) })]);
    return true;
  } catch {
    return false;
  }
}
