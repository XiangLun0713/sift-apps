import { useRef, useState } from 'react';
import { by } from '../ai/services';
import type { Command } from '../Palette';
import { type Answer, type Query, toTyped } from './filters';

/** Turns a question into filters. Null when Claude is off. */
export type Ask = ((question: string) => Promise<Answer>) | null;
/** Three words or more, without the signs that only code has. */
const QUESTION = /^[\p{L}\p{N}?,.'’@#/-]+(\s+[\p{L}\p{N}?,.'’@#/-]+){2,}$/u;

type Said = { to: string; busy?: boolean; note?: string; missed?: string };
/** The row in ⌘K that asks Claude, and what came of it. Claude is only asked when you choose the row. */
export function useAsk(onAsk: Ask, query: string, q: Query, onAnswer: (typed: string) => void) {
  const [answer, setAnswer] = useState<Said | null>(null);
  const said = answer?.to === query ? answer : null;
  const latest = useRef(query);
  latest.current = query;
  const run = () => {
    if (!onAsk || said?.busy) return;
    setAnswer({ to: query, busy: true });
    onAsk(query.trim()).then(
      (a) => {
        // What you typed since then counts for more.
        if (latest.current !== query) return;
        const next = toTyped(a);
        setAnswer(
          next ? { to: next, missed: a.missed } : { to: query, note: `${by('search')} found no filter in this.` },
        );
        if (next) onAnswer(next);
      },
      (e) => {
        if (latest.current === query) setAnswer({ to: query, note: `${by('search')} could not answer. ${e}` });
      },
    );
  };
  const asks = !!onAsk && !q.narrow && QUESTION.test(q.text);
  const name = said?.busy ? `${by('search')} is writing the filters` : `Ask ${by('search')} to turn this into filters`;
  const rows: Command[] = asks ? [{ id: 'ask', name, stays: true, run }] : [];
  return { said, rows };
}
