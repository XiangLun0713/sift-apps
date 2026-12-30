import { clean, type Look } from './look';

export const START = 'theme1-';
export const LONGEST_CODE = 4096;

/** Whether something of it cannot be given away. A picture never goes along. */
export const hasPicture = ({ back }: Look) => !!back?.art && 'picture' in back.art;
const without = (look: Look): Look =>
  hasPicture(look) ? { ...look, back: look.back!.gradient && { gradient: look.back!.gradient } } : look;

/** A theme as text, to give to someone else. */
export function toCode(look: Look): string {
  const bytes = new TextEncoder().encode(JSON.stringify(clean(without(look))));
  return START + btoa(String.fromCharCode(...bytes));
}
/** The theme in a pasted code, or null when it cannot be read. It is read as data, and only what Sift knows comes out. */
export function fromCode(text: string): Look | null {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > LONGEST_CODE) return null;
  try {
    const bytes = Uint8Array.from(atob(code.slice(START.length)), (c) => c.charCodeAt(0));
    const look = clean(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    return look && without(look);
  } catch {
    return null;
  }
}

/** The light and the dark one of a look, or the only one it has, each code on a line of its own. */
export const toCodes = (looks: Look[]) =>
  looks
    .toSorted((a, b) => Number(a.for === 'dark') - Number(b.for === 'dark'))
    .map(toCode)
    .join('\n');
/** One or two that belong together: one for each hour, with the same name. */
export function fromCodes(text: string): Look[] | null {
  const all = text.trim().split(new RegExp(`\\s*(?=${START})`));
  if (all.length > 2) return null;
  const looks = all.flatMap((code) => fromCode(code) ?? []);
  if (looks.length !== all.length) return null;
  const [a, b] = looks;
  return !b || (a!.for !== b.for && a!.name === b.name) ? looks : null;
}
