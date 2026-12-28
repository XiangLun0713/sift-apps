import { cleanShared, type Shared } from './layouts';

export const START = 'layout1-';
/** Four KB, which is far more than a layout needs. */
export const LONGEST_CODE = 4096;

/** A layout as text, to give to someone else. It says where panels stand, what they are called and which tools are pinned, and never what is in a plugin. */
export function toCode({ name, line, names, pins }: Shared): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ n: name, l: line, p: names, k: pins }));
  return START + btoa(String.fromCharCode(...bytes));
}

/** The layout in a pasted code, or null when it cannot be read. It is read as data and never run. */
export function fromCode(text: string): Shared | null {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > LONGEST_CODE) return null;
  try {
    const bytes = Uint8Array.from(atob(code.slice(START.length)), (c) => c.charCodeAt(0));
    const { n, l, p, k } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return cleanShared({ name: n, line: l, names: p, pins: k });
  } catch {
    return null;
  }
}
