import type { Suggestion } from '../api';
import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';
import type { Note } from '../talk';

/** What one AI said about one PR. The first comment is the one the keys decide on. */
export type Batch = { id: string; pr: string; door: string; all: [Suggestion, ...Suggestion[]] };

/** One row for each AI and PR, in the order they came in. Within it the comments go as the diff does. */
export function toBatches(all: Suggestion[], filesOf: (pr: string) => ChangedFile[] | null): Batch[] {
  const out = new Map<string, Suggestion[]>();
  for (const s of all) {
    const id = `${s.pr} ${s.door}`;
    out.set(id, [...(out.get(id) ?? []), s]);
  }
  return [...out].map(([id, list]) => {
    const files = filesOf(list[0]!.pr) ?? [];
    const at = (s: Suggestion) => files.findIndex((f) => f.path === s.path);
    const sorted = [...list].sort((a, b) => at(a) - at(b) || a.line - b.line || a.id - b.id);
    return { id, pr: list[0]!.pr, door: list[0]!.door, all: sorted as Batch['all'] };
  });
}

/** A kept comment is one of yours: you can change it, and it is posted with your review. */
export const toNote = (s: Suggestion): Note => ({
  id: `note-ai-${s.id}`,
  path: s.path,
  line: s.line,
  side: 'RIGHT',
  tag: null,
  text: s.text,
});

const AROUND = 4;
/** The new code around a line, without what was removed. */
export function around(files: ChangedFile[] | null, { path, line }: Suggestion): Line[] {
  const patch = files?.find((f) => f.path === path)?.patch;
  if (!patch) return [];
  return toLines(patch).filter((l): l is Line => !('gap' in l) && l.type !== '-' && Math.abs(l.new - line) <= AROUND);
}
