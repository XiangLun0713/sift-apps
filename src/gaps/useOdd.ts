import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { api } from '../api';
import type { Question } from '../api/questions';
import { fileKey, type Pr } from '../model';
import { type Odd, oddOnes, wantsText } from './odd';

/** A question that a fixed rule asks. It is answered like one of Claude's, and costs no AI. */
export type Ruled = Question & {
  odd: Odd;
  /** Found only in the whole file, so it came when you may have begun already. */
  late: boolean;
};
/** One PR reads no more files than this for it, because each is a question to GitHub. */
const MOST = 5;
const NONE: Ruled[] = [];

export function toQuestion(odd: Odd, late = false): Ruled {
  const { path, line, missing, near } = odd;
  const it = missing.includes('`') ? missing : `\`${missing}\``;
  return {
    ...{ path, line, lines: 1, odd, late },
    question: near.was ? `Should this route still have ${it}?` : `Should this new route have ${it} too?`,
    why: near.was
      ? 'It had it before this pull request.'
      : `The one at line ${near.line} has it, in the same part of the address.`,
    comment: near.was
      ? `this route no longer has ${it}. Is that meant?`
      : `the route at line ${near.line} has ${it}, and this one does not. Is that meant?`,
  };
}

/** Whether Claude asks about the same thing on the same lines already. */
export const covers = (q: Question, { odd }: Ruled) =>
  q.path === odd.path &&
  odd.line >= q.line - 2 &&
  odd.line < q.line + q.lines + 2 &&
  `${q.question} ${q.why} ${q.comment}`.includes(/@?[\w$.]+/.exec(odd.missing)?.[0] ?? odd.missing);

/** The questions of the rules about a PR you review. A neighbour outside the diff needs the whole file, so that one can come a moment later. */
export function useOdd(pr: Pr | undefined, place: (change: () => void) => void): Ruled[] {
  const [texts, setTexts] = useState<{ of: string; by: ReadonlyMap<string, string> } | null>(null);
  const id = pr ? fileKey(pr.raw) : '';
  const files = pr?.files;
  const known = !!files;
  const load = useEffectEvent(() => {
    const wanted = files?.filter(wantsText).slice(0, MOST) ?? [];
    if (!pr || !wanted.length) return;
    void Promise.allSettled(
      wanted.map(async (f) => [f.path, await api.fileText(pr.raw, f.path)] as const),
      // Without a file the rule still has the diff.
    ).then((all) => {
      const by = new Map(all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
      if (by.size) come(id, by);
    });
  });
  const come = useEffectEvent((of: string, by: ReadonlyMap<string, string>) => {
    if (of === id) place(() => setTexts({ of, by }));
  });
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each version of the code
  useEffect(() => load(), [id, known]);
  return useMemo(() => {
    if (!files) return NONE;
    const early = oddOnes(files);
    const all = texts?.of === id ? oddOnes(files, texts.by) : early;
    const known = (o: Odd) => early.some((e) => e.path === o.path && e.line === o.line);
    return all.length ? all.map((o) => toQuestion(o, !known(o))) : NONE;
  }, [files, texts, id]);
}
