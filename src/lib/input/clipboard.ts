/**
 * Getting an image out of the clipboard.
 *
 * Copying an image puts different things on the clipboard depending on the site and browser:
 * the image itself (image/png), HTML with an <img> in it, or just the image's link. These
 * helpers try them in that order. Fetching a link only downloads the picture the person
 * copied; nothing of theirs is sent anywhere.
 */

export class PasteError extends Error {}

/** Finds an image address in pasted HTML or text, if there is one. */
export function imageSrcFrom(html: string, text: string): string | null {
  if (html) {
    const img = new DOMParser().parseFromString(html, 'text/html').querySelector('img[src]');
    const src = img?.getAttribute('src');
    if (src) return src;
  }
  const t = text.trim();
  if (/^data:image\//i.test(t)) return t;
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  return null;
}

/** Downloads the image at a data: or http(s) address. */
export async function blobFromSrc(src: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(src, { mode: 'cors', credentials: 'omit' });
  } catch {
    // most sites block other pages from downloading their images
    throw new PasteError("That site doesn't let us grab the image. Right-click it, choose Copy image, then paste again.");
  }
  const blob = await res.blob();
  if (!res.ok || !blob.type.startsWith('image/')) throw new PasteError("That link isn't an image. Copy the image itself and paste again.");
  return blob;
}

/** Reads an image from the clipboard after a button tap (navigator.clipboard.read). */
export async function readClipboardImage(): Promise<Blob> {
  if (!navigator.clipboard?.read) {
    throw new PasteError('This browser can only paste with the keyboard. Press Ctrl+V (⌘V on Mac).');
  }
  let items: ClipboardItems;
  try {
    items = await navigator.clipboard.read();
  } catch {
    throw new PasteError('Allow clipboard access to paste, or press Ctrl+V (⌘V on Mac).');
  }

  for (const item of items) {
    const type = item.types.find((t) => t.startsWith('image/'));
    if (type) return item.getType(type);
  }

  const readText = async (type: string) => {
    const item = items.find((i) => i.types.includes(type));
    return item ? (await item.getType(type)).text() : '';
  };
  const src = imageSrcFrom(await readText('text/html'), await readText('text/plain'));
  if (src) return blobFromSrc(src);

  throw new PasteError('No image on your clipboard yet. Copy an image first, then tap Paste Image.');
}
