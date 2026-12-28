import { useEffect, useState } from 'react';

/** A picture of your own is too large for where the settings are, so it has a place of its own. */
const STORE = 'pictures';
export const MOST_PICTURES = 10;
const WIDEST = 2560;
const LARGEST = 350 << 10;
/** More than any camera makes. It is only ever read to draw it once. */
const LARGEST_FILE = 50 << 20;
const KINDS = ['image/png', 'image/jpeg', 'image/webp'];

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error ?? new Error('It could not be kept'));
  });
let opened: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  if (opened) return opened;
  const r = indexedDB.open('sift-looks', 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  opened = done(r);
  // Asked again next time.
  opened.catch(() => (opened = undefined));
  return opened;
}
const at = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);

const isPicture = (x: unknown): x is string => typeof x === 'string' && /^data:image\/jpeg;base64,[\w+/=]+$/.test(x);

async function drawn(from: ImageBitmap, wide: number, ground: string, quality: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(wide));
  canvas.height = Math.max(1, Math.round((from.height * wide) / from.width));
  const pen = canvas.getContext('2d')!;
  // Where the picture is see-through, the ground of the theme stands.
  pen.fillStyle = ground;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(from, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', quality));
}
/** Drawn again, so that nothing else that was in the file is kept, and as small as it has to be. */
async function smaller(file: Blob, ground: string): Promise<Blob> {
  if (!KINDS.includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP.');
  if (file.size > LARGEST_FILE) throw new Error('That picture is over 50 MB. Choose a smaller one.');
  const from = await createImageBitmap(file).catch(() => {
    throw new Error('That file is no picture that Sift can read.');
  });
  try {
    // A very tall one is held to the same number of points.
    let wide = Math.min(WIDEST, from.width, Math.sqrt((WIDEST * WIDEST * from.width) / from.height));
    for (let quality = 0.85; ; quality -= 0.15) {
      const blob = await drawn(from, wide, ground, quality);
      if (!blob) throw new Error('The picture could not be drawn.');
      if (blob.size <= LARGEST) return blob;
      if (quality < 0.55) {
        quality = 0.85;
        wide *= 0.75;
      }
    }
  } finally {
    from.close();
  }
}
const toText = (blob: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(r.error ?? new Error('The picture could not be read.'));
    r.readAsDataURL(blob);
  });

/** Keeps a picture and gives its name back. `used` are those that a look still has: the others make room. */
export async function keepPicture(file: Blob, ground: string, used: string[]): Promise<string> {
  const text = await toText(await smaller(file, ground));
  if (used.length >= MOST_PICTURES)
    throw new Error(`${MOST_PICTURES} pictures is the most. Remove a look with one first.`);
  const id = crypto.randomUUID();
  await done((await at('readwrite')).put(text, id));
  return id;
}
/** Takes away those that no look has. Only at the start, because Undo can bring a look back. */
export async function tidyPictures(used: string[]) {
  for (const id of await done((await at('readonly')).getAllKeys()))
    if (!used.includes(String(id))) await done((await at('readwrite')).delete(id));
}

/** The picture as text that an image can show. Null until it is there, and when it is gone. */
export function usePicture(id: string | null): string | null {
  const [found, setFound] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let gone = false;
    at('readonly')
      .then((s) => done(s.get(id) as IDBRequest<unknown>))
      .then((text) => {
        if (!gone && isPicture(text)) setFound({ id, text });
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [id]);
  return found?.id === id ? found.text : null;
}
