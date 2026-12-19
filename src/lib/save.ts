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
