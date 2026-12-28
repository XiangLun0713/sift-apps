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
