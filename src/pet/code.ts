import { isOld } from './design';
import { type Built, cleanLook, type Look, PART_IDS } from './look';

/** What Sift 1.1 can read, and what only a newer one can. The older one says that the second is no code of a pet. */
const START = { old: 'pet1-', styled: 'pet2-' };
const ANY = /^pet(\d{1,3})-/;
/** Far more than the longest real one needs. */
const LONGEST = 2000;

/** A pet as text, to give to someone else. It holds the name and the looks, and nothing else of yours. */
export function toCode(look: Look): string {
  const { name, style } = look;
  const plain =
    look.kind === 'drawn'
      ? { n: name, kind: 'drawn', style, px: look.cells }
      : { n: name, kind: 'parts', style, body: look.body, mark: look.mark, ...partsOf(look) };
  const start = isOld(style) ? START.old : START.styled;
  return start + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(plain))));
}
const partsOf = (look: Built) => Object.fromEntries(PART_IDS.map((p) => [p, look[p]]));

/** The pet in a pasted code, or null when any part of it is not known. It is read as data and never run. */
export function fromCode(text: string): Look | null {
  const code = text.trim();
  const start = Object.values(START).find((s) => code.startsWith(s));
  if (!start || code.length > LONGEST) return null;
  try {
    const bytes = Uint8Array.from(atob(code.slice(start.length)), (c) => c.charCodeAt(0));
    const { n, px, ...rest } = JSON.parse(new TextDecoder().decode(bytes));
    return cleanLook({ ...rest, name: n, cells: px });
  } catch {
    return null;
  }
}
/** Why a text gave no pet. */
export const whyNot = (text: string) =>
  Number(ANY.exec(text.trim())?.[1]) > Object.keys(START).length
    ? 'This pet comes from a newer Sift. Update Sift, and then add it.'
    : 'That is not the code of a pet. Copy all of it, from “pet1-” or “pet2-” to the end.';
