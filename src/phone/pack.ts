import { refOf } from '../api';
import type { Question } from '../api/questions';
import { minutes } from '../focus';
import type { Pr } from '../model';
import { toLines } from '../patch';
import { nameOf } from '../questions/stops';
import { plain } from '../review';
import type { CodeLine, PackedPr } from './bag';

/** Lines of code around a question, and the most a phone shows for one. */
const AROUND = 2;
const MOST = 40;

/** The changed lines a question is about, with a little around them. */
export function codeFor(q: Question, pr: Pr): CodeLine[] {
  const patch = pr.files?.find((f) => f.path === q.path)?.patch;
  if (!patch) return [];
  return toLines(patch)
    .flatMap((l) =>
      'gap' in l || l.new < q.line - AROUND || l.new >= q.line + q.lines + AROUND
        ? []
        : [{ type: l.type, n: l.type === '-' ? l.old : l.new, text: l.text }],
    )
    .slice(0, MOST);
}

/** One PR with the questions that are still open, or null when none is. */
export function packPr(pr: Pr, questions: Question[], answered: (name: string) => boolean): PackedPr | null {
  const open = questions.filter((q) => !answered(nameOf(q)));
  if (!open.length) return null;
  return {
    pr: refOf(pr.raw),
    key: pr.key,
    commit: pr.raw.headRefOid,
    title: pr.title,
    author: pr.author,
    risk: pr.risk,
    minutes: minutes(pr),
    summary: pr.reading?.summary ?? '',
    questions: open.map((q) => ({
      name: nameOf(q),
      path: q.path,
      line: q.line,
      question: q.question,
      why: q.why,
      comment: plain(q.comment),
      ...(q.unsure ? { unsure: q.unsure } : {}),
      code: codeFor(q, pr),
    })),
  };
}
