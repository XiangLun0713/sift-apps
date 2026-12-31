import { useMemo } from 'react';
import { aiOf, whoDoes } from '../ai/services';
import type { Review } from '../app/useReview';
import type { Rows } from '../app/useRows';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import type { Doubt } from '../questions/doubts';
import { useAnswers } from '../questions/useAnswers';
import { type QuestionState, useQuestions } from '../questions/useQuestions';
import { type Laid, rowKey } from './rows';

const NO_ONE: Pick<Rows, 'ids' | 'shown'> = { ids: [], shown: [] };
/** What Claude or a rule asked before about the PR you decide about now. Nothing is asked of an AI here. */
export const useAsked = ({ config, queue, rows, drafts, scroll }: Sift, pr: Pr | undefined) =>
  useQuestions(false, whoDoes(aiOf(config), 'read') ?? '', queue, { ...rows, ...NO_ONE, pr }, drafts, scroll);

/** Those questions on their lines in the whole, and your answers to them. */
export function useDoubts(
  { pane, reading, notices }: Sift,
  asked: QuestionState,
  review: Review,
  now: number,
  laid: Laid | undefined,
  go: (id: string, row: string | undefined) => void,
) {
  const rowOf = (d: Doubt) => (d.path ? laid?.rows.get(rowKey(now, d.path, 'RIGHT', d.line)) : undefined);
  const goPlace = (id: string) => {
    const d = asked.all.find((x) => x.id === id);
    if (d) go(id, rowOf(d)?.row);
  };
  const answers = useAnswers(
    asked,
    pane,
    { ...reading, goPlace, onward: () => {} },
    { ...review, editNote: (id) => document.querySelector<HTMLTextAreaElement>(`#${id} textarea`)?.focus() },
    notices,
  );
  const standing = JSON.stringify(asked.all.map(({ id, path, line }) => [id, path, line]));
  /** Which row each stands above, by file. One whose line does not show is named above the code. */
  const { under, above } = useMemo(() => {
    const under: Record<string, Record<string, Doubt[]>> = {};
    const above: Doubt[] = [];
    for (const d of asked.all) {
      const at = rowOf(d);
      if (at) ((under[at.file] ??= {})[at.row] ??= []).push(d);
      else above.push(d);
    }
    return { under, above };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- an answer does not move the question
  }, [laid, now, standing]);
  return { answers, under, above, goPlace };
}
