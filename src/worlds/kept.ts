import { box, done } from '../box';

/** What makes the themes that you added move, each with its own text and picture. It is far too large for where the settings are. */
const [THEMES, PICTURES] = ['themes', 'pictures'];
const work = box('sift-moving', [THEMES, PICTURES]);
export type Kept = { id: string; name: string; text: string };

const isKept = (x: unknown): x is Kept =>
  !!x && typeof x === 'object' && ['id', 'name', 'text'].every((k) => typeof (x as never)[k] === 'string');
const isId = (id: string) => /^moving-[\da-f-]{36}$/.test(id);
/** The two looks of the theme have the same `pair`, and that is how they are found. */
export const idFor = (pair: string) => `moving-${pair}`;
export const pairOf = ({ id }: Kept) => id.slice(idFor('').length);

export async function readKept(): Promise<Kept[]> {
  const all: unknown[] = await done((await work('readonly')).objectStore(THEMES).getAll());
  return all.filter(isKept).filter((k) => isId(k.id));
}
export async function readPicture(id: string): Promise<string | null> {
  const text: unknown = await done((await work('readonly')).objectStore(PICTURES).get(id));
  return typeof text === 'string' && /^data:image\/webp;base64,[\w+/=]+$/.test(text) ? text : null;
}
const whole = (t: IDBTransaction) =>
  new Promise<void>((ok, no) => {
    t.oncomplete = () => ok();
    t.onabort = () => no(t.error ?? new Error('It could not be kept'));
  });
/** Both or none, so that no theme is ever without its picture. */
export async function writeKept(kept: Kept, picture: string | null) {
  const t = await work('readwrite');
  t.objectStore(THEMES).put(kept, kept.id);
  if (picture) t.objectStore(PICTURES).put(picture, kept.id);
  else t.objectStore(PICTURES).delete(kept.id);
  await whole(t);
}
export async function dropKept(id: string) {
  const t = await work('readwrite');
  for (const s of [THEMES, PICTURES]) t.objectStore(s).delete(id);
  await whole(t);
}
