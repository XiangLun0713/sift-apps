import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { api, type Mark } from '../api';
import type { Question, Questions } from '../api/questions';
import type { Drafts } from '../app/useDrafts';
import type { QueueState } from '../app/useQueue';
import type { Rows } from '../app/useRows';
import type { Scroll } from '../app/useScroll';
import { fileKey, type RawPr } from '../model';
import { firstInView } from '../reading-aids/rows';
import { useSetting } from '../settings';
import type { Note } from '../talk';
import { doubtsOf, nameOf, stopsOf } from './stops';

/** Passing a PR on the way to another should not cost a read. */
const STAY = 1500;
/** Answers are remembered for this many versions of PRs. */
const KEPT = 200;

export type Asked = Question & { id: string; name: string; answer: 'fine' | 'asked' | null; note: Note | undefined };
/** `since` is there while Claude writes. */
type Known = { said?: Questions; since?: number; error?: string };

/** Lets something new into the diff while the code you are looking at stays where it is. */
function inPlace(pane: HTMLElement | null, change: () => void) {
  const row = pane && firstInView(pane);
  const top = row?.getBoundingClientRect().top ?? 0;
  flushSync(change);
  if (row?.isConnected) pane!.scrollTop += row.getBoundingClientRect().top - top;
}

export type QuestionState = ReturnType<typeof useQuestions>;
/** The questions about the PR you are on, and what you answered. Asked once you stay on a PR that is not low risk. */
export function useQuestions(ai: boolean, { me }: QueueState, { pr }: Rows, { drafts }: Drafts, { diff }: Scroll) {
  const [known, setKnown] = useState<Record<string, Known>>({});
  const [fine, setFines] = useSetting<Record<string, string[]>>('fine', {});
  const on = me && pr && pr.author !== me && pr.raw.state === 'OPEN' && pr.files?.length ? pr : undefined;
  const id = on ? fileKey(on.raw) : '';
  const doubts = JSON.stringify(on ? doubtsOf(on.raw) : []);
  const now = (id && known[id]) || {};
  const { said } = now;
  const latest = useRef({ id, doubts });
  latest.current = { id, doubts };

  const learn = (of: string, what: Known) =>
    inPlace(of === latest.current.id ? diff.current : null, () =>
      setKnown((o) => ({ ...o, [of]: { ...o[of], ...what } })),
    );
  /** What is stored, with what the author is not sure about now. Nothing goes to Claude. */
  const look = (raw: RawPr) => {
    const of = fileKey(raw);
    api.questions(raw, false, doubtsOf(raw), 'never').then(
      (q) => learn(of, { said: q, error: undefined }),
      (e) => learn(of, { error: String(e) }),
    );
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each version of the code and of the author's doubts
  useEffect(() => {
    if (on) look(on.raw);
  }, [id, doubts]);

  const canAsk = ai && !!on && !!said && !said.told && !now.since;
  const ask = () => {
    if (!on || !canAsk) return;
    const { raw } = on;
    setKnown((o) => ({ ...o, [id]: { ...o[id], since: Date.now(), error: undefined } }));
    api.questions(raw, false, doubtsOf(raw), 'once').then(
      (q) => {
        learn(id, { said: q, since: undefined });
        // The author may have marked another line in the meantime.
        if (latest.current.id === id && latest.current.doubts !== doubts) look(raw);
      },
      (e) => learn(id, { error: String(e), since: undefined }),
    );
  };
  /** The first read says where to look, so the questions wait for it. */
  const wanted = ai && !!on?.reading && on.risk !== 'low';
  const due = wanted && canAsk && !now.error ? id : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: one wait for each version of the code
  useEffect(() => {
    if (!due) return;
    const t = setTimeout(ask, STAY);
    return () => clearTimeout(t);
  }, [due]);

  const notes = pr && drafts[pr.key]?.notes;
  const all = useMemo(
    () =>
      (said?.questions ?? []).map((q, i): Asked => {
        const name = nameOf(q);
        const note = notes?.find((n) => n.asks === name);
        const answer = note ? 'asked' : fine[id]?.includes(name) ? 'fine' : null;
        return { ...q, id: `ask${i}`, name, note, answer };
      }),
    [said, notes, fine, id],
  );
  const asked = said?.questions;
  const places = pr?.reading?.places;
  // Kept while you answer, so that the diff is not drawn again for each answer.
  const stops = useMemo(
    () =>
      stopsOf(
        (asked ?? []).map((q, i) => ({ ...q, id: `ask${i}` })),
        places ?? [],
      ),
    [asked, places],
  );
  /** `of` is a PR at one version of its code, as `fileKey` names it. */
  const setFineOf = (of: string, name: string, yes: boolean) =>
    setFines(({ [of]: old = [], ...rest }) => {
      const next = [...old.filter((x) => x !== name), ...(yes ? [name] : [])];
      return Object.fromEntries([...Object.entries(rest), [of, next] as const].slice(-KEPT));
    });
  /** A question that was fine is a comment Claude would have sent and you did not want. */
  const marks = all.flatMap((q): Mark[] =>
    q.answer === 'fine' && q.comment ? [{ what: 'drop', note: { path: q.path, was: q.comment, text: q.comment } }] : [],
  );
  return {
    all,
    stops,
    told: !!said?.told,
    lost: said?.lost ?? 0,
    writing: !!now.since || (wanted && !said?.told && !now.error),
    error: now.error,
    canAsk,
    ask,
    retry: () => {
      if (said) ask();
      else if (on) look(on.raw);
    },
    setFine: (name: string, yes: boolean) => setFineOf(id, name, yes),
    fine,
    setFineOf,
    /** What was written elsewhere in Sift, so that no PR still shows what was known before. */
    learn,
    marks,
  };
}
