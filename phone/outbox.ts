import type { PhoneAnswer } from '../src/api/phone';
import type { Bag, PackedPr, PackedQuestion } from '../src/phone/bag';

/** An answer can be taken back for this long, and only then goes to the Mac. */
export const UNDO_MS = 5000;

/** `sent` once the Mac has it. It stays until the Mac packs a queue without the question, or it would show again. */
export type Given = PhoneAnswer & { at: number; sent?: true };
export type Held = { key: string; bag: Bag | null; given: Given[] };

const isFor = (g: Given, pr: PackedPr, q: PackedQuestion) =>
  g.pr === pr.key && g.commit === pr.commit && g.question === q.name;

export type Open = { pr: PackedPr; q: PackedQuestion };
/** The questions without an answer. Those you skipped come last. */
export function open({ bag, given }: Held, skipped: string[] = []): Open[] {
  const all = (bag?.prs ?? []).flatMap((pr) =>
    pr.questions.filter((q) => !given.some((g) => isFor(g, pr, q))).map((q) => ({ pr, q })),
  );
  const late = (o: Open) => skipped.lastIndexOf(nameOf(o));
  return all.toSorted((a, b) => late(a) - late(b));
}
export const nameOf = ({ pr, q }: Open) => `${pr.key}@${pr.commit}:${q.name}`;

/** Those the Mac may have now, without the time, which is only for this phone. */
export const due = (given: Given[], now: number): PhoneAnswer[] =>
  given
    .filter((g) => !g.sent && now - g.at >= UNDO_MS)
    .map(({ id, pr, commit, question, say, text }) => ({ id, pr, commit, question, say, text }));

export const waiting = (given: Given[]) => given.filter((g) => !g.sent).length;

/** The last answer, while it can still be taken back. */
export function undoable(given: Given[], now: number): Given | undefined {
  const last = given.at(-1);
  return last && !last.sent && now - last.at < UNDO_MS ? last : undefined;
}

export const markSent = (given: Given[], ids: string[]): Given[] =>
  given.map((g) => (ids.includes(g.id) ? { ...g, sent: true as const } : g));

/** A newer queue. What the Mac has and no longer asks can go. What it has not got yet always stays. */
export const unpack = (held: Held, bag: Bag): Held => ({
  ...held,
  bag,
  given: held.given.filter((g) => !g.sent || bag.prs.some((pr) => pr.questions.some((q) => isFor(g, pr, q)))),
});
