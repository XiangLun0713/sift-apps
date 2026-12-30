import { isEmoji } from '../emoji';
import { aboutKind, isKind, type Kind } from './kinds';
import { svgFault } from './svg';

/** One folder of the marketplace as it came: text that anyone can have written. */
export type Raw = { kind: string; folder: string; files: Record<string, string> };
/** One that was looked at. All of it is still only text. */
export type Item = {
  kind: Kind;
  folder: string;
  name: string;
  line: string;
  /** The GitHub name of who sent it in. */
  owner: string;
  icon: { emoji: string } | { svg: string };
  about: string;
  /** The code of a plugin, or the code to share a layout or a pet. */
  text: string;
};

/** All files of an item together. */
export const LONGEST_ITEM = 40 << 10;
const LONGEST_LINE = 120;
/** What stands beside a theme that can move, when it has one. */
export const PICTURE = 'picture.webp';
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9 -]*[A-Za-z0-9])?$/;
const LOGIN = /^[a-z\d](?:-?[a-z\d]){0,38}$/i;
/** Letters that nobody sees, or that turn the order of the others around. Two of them only join letters or emoji. */
const HIDDEN = /(?![\t\u200c\u200d])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

/** The folder of a name. Two names that look alike have the same one, so only one of them can be there. */
export const folderOf = (name: string) => name.toLowerCase().replace(/[ -]+/g, '-').replace(/^-|-$/g, '');

/** What is wrong with an item, in words for who made it, and the item itself once nothing is. */
export function readItem({ kind, folder, files }: Raw): { item: Item | null; faults: string[] } {
  if (!isKind(kind)) return { item: null, faults: [`Sift knows no kind called “${kind}”`] };
  const about = aboutKind(kind);
  const byHand = about.hand && files[about.hand.file] !== undefined ? about.hand : undefined;
  const { one, file, named } = byHand ?? about;
  const { longestName } = about;
  const thing = (files[file] ?? '').trim();
  const sha = byHand?.picture(thing) ?? null;
  const faults: string[] = [];
  const size = Object.values(files).reduce((n, text) => n + new TextEncoder().encode(text).length, 0);
  if (size > LONGEST_ITEM) faults.push('All of it together is over 40 KB');
  for (const [path, text] of Object.entries(files)) {
    if (!['item.json', 'about.md', 'icon.svg', file, ...(sha ? [PICTURE] : [])].includes(path))
      faults.push(`${path} does not belong to a ${one}`);
    const hidden = text.split('\n').findIndex((l) => HIDDEN.test(l.replace(/\r$/, '')));
    if (hidden >= 0) faults.push(`${path}, line ${hidden + 1}: there is a letter that nobody can see`);
  }

  let said: Record<string, unknown> = {};
  try {
    const read: unknown = JSON.parse(files['item.json'] ?? '');
    if (read && typeof read === 'object' && !Array.isArray(read)) said = read as typeof said;
  } catch {
    faults.push('item.json is missing, or is not JSON');
  }
  const { name, line, owner, icon, ...rest } = said;
  const text = (x: unknown) => (typeof x === 'string' ? x : '');
  for (const key of Object.keys(rest)) faults.push(`item.json has “${key}”, which nothing shows`);
  if (!NAME.test(text(name)) || text(name).length > longestName)
    faults.push(`The name needs 1 to ${longestName} plain letters, numbers, spaces and dashes`);
  else if (folderOf(text(name)) !== folder) faults.push(`The folder of “${text(name)}” is ${folderOf(text(name))}`);
  if (!text(line).trim() || text(line).length > LONGEST_LINE || /[\r\n]/.test(text(line)))
    faults.push(`It needs one line that says what it does, of at most ${LONGEST_LINE} letters`);
  if (!LOGIN.test(text(owner))) faults.push('The owner is not a GitHub name');

  const svg = files['icon.svg'];
  if ((icon === undefined) === (svg === undefined)) faults.push('It needs an icon: one emoji, or a file icon.svg');
  else if (svg !== undefined) {
    const fault = svgFault(svg);
    if (fault) faults.push(fault);
  } else if (!isEmoji(text(icon))) faults.push('The icon has to be one emoji');

  const words = files['about.md'] ?? '';
  if (!words.trim()) faults.push('about.md is missing or empty');
  const wrongs = thing ? (byHand?.wrong(thing) ?? []) : [];
  // It is no text, so only its name is seen here. Rust looks at the picture itself.
  if (sha && files[PICTURE] === undefined) faults.push(`${PICTURE} is missing`);
  if (!thing) faults.push(`${file} is missing or empty`);
  else if (wrongs.length) faults.push(...wrongs.map((w) => `${file}: ${w}`));
  else if (named) {
    const inside = named(thing);
    if (inside === null) faults.push(`${file} is not the code of a ${one}. Copy all of it`);
    else if (inside !== name) faults.push(`The ${one} in ${file} is called “${inside}”, and not as the item`);
  }
  if (faults.length) return { item: null, faults };
  const item: Item = {
    kind,
    folder,
    name: text(name),
    line: text(line).trim(),
    owner: text(owner),
    icon: svg === undefined ? { emoji: text(icon) } : { svg },
    about: words,
    text: thing,
  };
  return { item, faults };
}
/** What stands for an item where it is kept or chosen. */
export const idOf = ({ kind, folder }: Pick<Item, 'kind' | 'folder'>) => `${kind}/${folder}`;
