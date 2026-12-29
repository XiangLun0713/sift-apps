import type { ChangedFile } from './model';
import { shownLines } from './reading';
import { moveSpan, type Span, suggests } from './several/span';
import { moveLine } from './since';
import { type Draft, marked, type Note, type Tag } from './talk';

export type RawDraft = {
  comments: { path: string; line: number; tag: Tag; text: string; why: string }[];
  dropped: { what: string; why: string }[];
  unread: { path: string }[];
};
export type RawAgain = { verdicts: { number: number; holds: boolean; why: string; line: number }[] };

/** Holds Claude to the tone rules that can be checked: no tag of its own, no bold, no exclamation marks, no long dashes. */
export const plain = (text: string) =>
  text
    .split(/(`[^`]*`)/)
    .map((t, i) =>
      i % 2
        ? t
        : t
            .replace(/\*\*/g, '')
            .replace(/\s*[—–]\s*/g, ', ')
            .replace(/!+(?=\s|$)/g, '.'),
    )
    .join('')
    .replace(/^\s*\[\w+\]\s*/, '')
    .trim();

/** GitHub refuses a whole review when one comment is on a line outside the diff, so such a comment goes to the PR as a whole. */
function put(note: Note, files: ChangedFile[], { start, line }: { start?: number; line: number | null }): Note {
  const patch = files.find((f) => f.path === note.path)?.patch;
  const fits = line !== null && !!patch && (note.side === 'LEFT' || shownLines(patch).has(line));
  // Code for several lines would take the place of the wrong ones when they are not all there.
  const whole = start !== undefined || !note.start || !suggests(note.text);
  if (fits && whole) return { ...note, start, line: line! };
  const name = `\`${note.path!.split('/').pop()}\`:${/^\s*[`~]{3}/.test(note.text) ? '\n\n' : ' '}`;
  return { ...note, path: null, start: undefined, line: 0, side: 'RIGHT', text: name + note.text };
}

export function toNotes(raw: RawDraft, files: ChangedFile[], id: string): Note[] {
  const index = new Map(files.map((f, i) => [f.path, i]));
  return raw.comments
    .map((c, i): Note => ({
      id: `${id}-${i}`,
      path: c.path,
      line: c.line,
      side: 'RIGHT',
      tag: c.tag,
      text: plain(c.text),
      by: 'claude',
      why: c.why,
    }))
    .map((n) => put(n, files, n))
    .map((n) => ({ ...n, was: marked(n) }))
    .sort(
      (a, b) =>
        Number(!!a.path) - Number(!!b.path) || (index.get(a.path!) ?? 0) - (index.get(b.path!) ?? 0) || a.line - b.line,
    );
}

/** What the draft suggests. You still choose, and nothing is marked before you do. */
export const suggested = (notes: Note[]) =>
  notes.some((n) => n.tag === 'R') ? 'REQUEST_CHANGES' : notes.length ? 'COMMENT' : 'APPROVE';

/** The comments Claude is asked about again after a push. Yours are only moved, never judged. */
export const toAsk = (d: Draft) => d.notes.filter((n) => n.by && n.keep !== false && n.path && n.line);

/** The draft on the newest code: fixed points gone, the rest on the right lines, your words untouched. */
export function restand(
  d: Draft,
  asked: Note[],
  again: RawAgain | null,
  before: ChangedFile[],
  now: ChangedFile[],
  commit: string,
): { draft: Draft; fixed: number } {
  let fixed = 0;
  const dropped = [...(d.claude?.dropped ?? [])];
  const notes = d.notes.flatMap((old) => {
    // A question about the new code is asked again, also when you let it go with this comment before.
    const n = old.keep === false ? { ...old, about: undefined } : old;
    if (!n.path) return [n];
    if (!n.line) return [now.some((f) => f.path === n.path) ? n : put(n, now, { line: null })];
    const was = before.find((f) => f.path === n.path)?.patch;
    const is = now.find((f) => f.path === n.path)?.patch;
    const move = (line: number) => moveLine(was, is, line, n.side);
    const moved: Span | { line: number | null } = moveSpan(n, move) ?? { line: move(n.line) };
    const v = again?.verdicts.find((x) => asked[x.number - 1]?.id === n.id);
    if (v && !v.holds) {
      fixed++;
      dropped.push({ what: n.text, why: v.why });
      return [];
    }
    const other = v && v.line !== moved.line && is && shownLines(is).has(v.line);
    return [put(n, now, other ? { line: v.line } : moved)];
  });
  return { draft: { ...d, notes, commit, ...(d.claude ? { claude: { ...d.claude, dropped } } : {}) }, fixed };
}

/** What later drafts can learn from this one. */
export const lessons = (d: Draft) =>
  d.notes.flatMap((n) => {
    if (!n.by || !n.was) return [];
    if (n.keep === false) return [`Dropped: "${n.was}"`];
    return n.keep && n.text.trim() && marked(n) !== n.was ? [`Rewrote: "${n.was}" to: "${marked(n)}"`] : [];
  });
