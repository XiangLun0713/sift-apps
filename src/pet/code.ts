import { type Built, cleanLook, type Look, PART_IDS } from './look';

const START = 'pet1-';
/** Far more than the longest real one needs. */
const LONGEST = 2000;

/** A pet as text, to give to someone else. It holds the name and the looks, and nothing else of yours. */
export function toCode(look: Look): string {
  const { name } = look;
  const plain =
    look.kind === 'drawn'
      ? { n: name, kind: 'drawn', px: look.cells }
      : { n: name, kind: 'parts', body: look.body, mark: look.mark, ...partsOf(look) };
  return START + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(plain))));
}
const partsOf = (look: Built) => Object.fromEntries(PART_IDS.map((p) => [p, look[p]]));

/** The pet in a pasted code, or null when any part of it is not known. It is read as data and never run. */
export function fromCode(text: string): Look | null {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > LONGEST) return null;
  try {
    const bytes = Uint8Array.from(atob(code.slice(START.length)), (c) => c.charCodeAt(0));
    const { n, px, ...rest } = JSON.parse(new TextDecoder().decode(bytes));
    return cleanLook({ ...rest, name: n, cells: px });
  } catch {
    return null;
  }
}
