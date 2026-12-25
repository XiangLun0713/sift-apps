import type { ChangedFile } from '../model';
import { toLines } from '../patch';
import { kindOf } from '../risk';

/** Splits code into its words, and keeps them. */
export const WORD = /([\p{L}_$][\p{L}\p{N}_$]*)/u;
const MADE =
  /^(\s*)(?:(?:export|default|public|internal|protected|abstract|final|open|async|declare|pub(?:\([^)]*\))?|unsafe|static|override)\s+)*(function\*?|class|interface|type|enum|def|fn|func|fun|struct|trait|protocol|object|const|let|var|val)\s+([\p{L}_$][\p{L}\p{N}_$]*)/u;
/** Values inside a function are nobody else's business, unlike those at the start of a line. */
const VALUE = ['const', 'let', 'var', 'val'];
const MOST = 40;

/** What a line gives a name to, if others could use it. */
export function madeIn(text: string): string | null {
  const [, space, what, name] = MADE.exec(text) ?? [];
  return !name || (space && VALUE.includes(what!)) ? null : name;
}

/** The names whose code a PR changes: made, removed, or changed inside. */
export function namesOf(files: ChangedFile[]): string[] {
  const out = new Set<string>();
  for (const f of files) {
    if (!f.patch || kindOf(f.path) !== 'code' || /\.(json|ya?ml|toml|css|html)$/.test(f.path)) continue;
    let within: string | null = null;
    for (const l of toLines(f.patch)) {
      const text = 'gap' in l ? l.gap : l.text;
      const made = madeIn(text);
      // What starts at the edge and is no name of ours ends the one before, such as an import.
      if (made || /^[^\s})\]]/.test(text) || 'gap' in l) within = made;
      if (within && 'type' in l && l.type !== ' ' && l.text.trim()) out.add(within);
    }
  }
  return [...out].slice(0, MOST);
}
