import { by } from './ai/services';
import type { ChangedFile, Pr } from './model';
import { kindOf, riskInQuestion } from './risk';

/** What Claude said about one PR, and which files it did not get to see. */
export type Said = {
  summary: string;
  read: { path: string; line: number; lines: number; why: string }[];
  skim: string;
  think: string;
  hold: string;
};
export type RawBrief = { said: Said; unread: { path: string; why: 'text' | 'long' }[] };
/** The second read, which only looks for bugs. */
export type RawCheck = { said: { bugs: { path: string; line: number; what: string }[]; hold: string } };
/** Lines to look at, and why. */
export type Stop = { id: string; path: string; line: number; lines: number; why: string };
/** `bug` is one the second read found. */
export type Place = Stop & { from: number; to: number; bug?: true };
export type Unread = { path: string; why: 'text' | 'long'; lines: number; code: boolean };
export type Reading = {
  summary: string;
  places: Place[];
  skim: string;
  think: string;
  hold: string;
  unread: Unread[];
  checked: boolean;
};
export type StackSaid = { title: string; summary: string; start: { number: number; why: string }[]; think: string };

/** Where each new-side line sits in its patch, from 0 to 1, for the lines the diff shows. */
export function shownLines(patch: string): Map<number, number> {
  const out = new Map<number, number>();
  const lines = patch.split('\n');
  let n = 0;
  lines.forEach((l, i) => {
    const hunk = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (hunk) n = Number(hunk[1]) - 1;
    else if (l[0] !== '-' && l[0] !== '\\') out.set(++n, i / lines.length);
  });
  return out;
}

/** Keeps only places that really are in the diff, in the order they are on screen. */
export function toReading(raw: RawBrief, files: ChangedFile[], check: RawCheck | null = null): Reading {
  const index = new Map(files.map((f, i) => [f.path, i]));
  const taken = new Set<string>();
  const bugs =
    check?.said.bugs.map((b) => ({
      path: b.path,
      line: b.line,
      lines: 1,
      why: `Possible bug: ${b.what}`,
      bug: true,
    })) ?? [];
  const places = [...bugs, ...raw.said.read]
    .flatMap((r, i): Place[] => {
      const patch = files[index.get(r.path) ?? -1]?.patch;
      const shown = patch ? shownLines(patch) : null;
      const from = shown?.get(r.line);
      const id = `${r.path}:${r.line}`;
      if (from === undefined || taken.has(id)) return [];
      taken.add(id);
      const lines = Math.max(1, Math.min(60, r.lines));
      const last = [...Array(lines).keys()]
        .map((k) => shown!.get(r.line + k))
        .filter((x) => x !== undefined)
        .at(-1);
      const place = { id: `read${i}`, path: r.path, line: r.line, lines, why: r.why, from, to: last ?? from };
      return [i < bugs.length ? { ...place, bug: true } : place];
    })
    .sort((a, b) => index.get(a.path)! - index.get(b.path)! || a.line - b.line);
  const unread = raw.unread.flatMap((u) => {
    const f = files[index.get(u.path) ?? -1];
    return f ? [{ ...u, lines: f.add + f.del, code: kindOf(f.path) === 'code' }] : [];
  });
  return { ...raw.said, hold: raw.said.hold.trim() || check?.said.hold.trim() || '', places, unread, checked: !!check };
}

/** Why Claude keeps a low-risk PR out of the fast lane, or null when it does not. */
export function heldBack(p: Pr): string | null {
  if (!p.reading) return `${by('read')} has not read it yet.`;
  if (p.reading.unread.some((u) => u.code)) return `${by('read')} has not read all of its code.`;
  if (p.reading.hold) return p.reading.hold;
  return p.reading.checked ? null : 'It is waiting for its second read, which looks for bugs.';
}

/** Would be in the fast lane, except that nobody has looked for bugs yet. */
export const needsSecondRead = (p: Pr) =>
  p.risk === 'low' &&
  p.byName &&
  !!p.reading &&
  !p.reading.checked &&
  !p.reading.hold &&
  !p.reading.unread.some((u) => u.code) &&
  p.raw.reviewDecision !== 'APPROVED' &&
  !p.raw.isDraft;

/** What the stack is described from. Nothing here changes unless the code or Claude's answers do. */
export const stackQuestion = (prs: Pr[]) =>
  `A stack of ${prs.length} pull requests in ${prs[0]!.repo}. The first one is the bottom.\n\n${prs
    .map(
      (p, i) =>
        `<pr number="${p.n}" position="${i + 1}">\nTitle: ${p.raw.title}\nSize: +${p.raw.additions} -${p.raw.deletions}, risk ${riskInQuestion(p)}\nSummary: ${p.reading?.summary}\nOpinion: ${p.reading?.think}\n</pr>`,
    )
    .join('\n')}`;
