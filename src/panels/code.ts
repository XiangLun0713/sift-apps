import { cleanShared, type Shared } from './layouts';

export const START = 'layout1-';
/** Four KB, which is far more than a layout needs. */
export const LONGEST_CODE = 4096;

/** A layout as text, to give to someone else. It says where panels stand, and what they are called, and never what is in a plugin. */
export function toCode({ name, line, names }: Shared): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ n: name, l: line, p: names }));
  return START + btoa(String.fromCharCode(...bytes));
}

/** The layout in a pasted code, or null when it cannot be read. It is read as data and never run. */
export function fromCode(text: string): Shared | null {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > LONGEST_CODE) return null;
  try {
    const bytes = Uint8Array.from(atob(code.slice(START.length)), (c) => c.charCodeAt(0));
    const { n, l, p } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return cleanShared({ name: n, line: l, names: p });
  } catch {
    return null;
  }
}
