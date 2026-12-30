import { box, done } from '../box';

/** The themes that you added, each with its own text and picture. They are far too large for where the settings are. */
const [THEMES, PICTURES] = ['themes', 'pictures'];
const work = box('sift-moving', [THEMES, PICTURES]);
/** The name is your own, when you had one with that name already. */
export type Kept = { id: string; name: string; text: string };

const isKept = (x: unknown): x is Kept =>
  !!x && typeof x === 'object' && ['id', 'name', 'text'].every((k) => typeof (x as never)[k] === 'string');
const isId = (id: string) => /^moving-[\da-f-]{36}$/.test(id);
export const newId = () => `moving-${crypto.randomUUID()}`;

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
