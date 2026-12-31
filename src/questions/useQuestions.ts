import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { Questions } from '../api/questions';
import type { Drafts } from '../app/useDrafts';
import { type QueueState, readKey } from '../app/useQueue';
import type { Rows } from '../app/useRows';
import type { Scroll } from '../app/useScroll';
import { covers, useOdd } from '../gaps/useOdd';
import { fileKey, type Pr, type RawPr } from '../model';
import { useSetting } from '../settings';
import type { Note } from '../talk';
import { type Raised, toDoubts } from './doubts';
import { inPlace } from './inPlace';
import { doubtsOf, finesOf, nameOf, stopsOf } from './stops';

/** Passing a PR on the way to another should not cost a read. */
const STAY = 1500;
/** Answers are remembered for this many versions of PRs. */
const KEPT = 200;

const NO_NOTES: Note[] = [];
/** `since` is there while Claude writes. */
type Known = { said?: Questions; since?: number; error?: string };

export type QuestionState = ReturnType<typeof useQuestions>;
/** The questions about the PR you are on, and what you answered. Asked once you stay on a PR that is not low risk. */
export function useQuestions(
  ai: boolean,
  reader: string,
  { me }: QueueState,
  { pr, ids, shown }: Rows,
  { drafts }: Drafts,
  { diff }: Scroll,
) {
  const [known, setKnown] = useState<Record<string, Known>>({});
  const [fine, setFines] = useSetting<Record<string, string[]>>('fine', {});
  /** What is stored for the PRs next to yours in the list, looked up before you get there. */
  const ahead = useRef(new Map<string, { said: Questions; doubts: string }>());
  const has = (p: Pr | undefined) =>
    me && p && p.author !== me && p.raw.state === 'OPEN' && p.files?.length ? p : undefined;
  const on = has(pr);
  const id = on ? readKey(on.raw, reader) : '';
  /** What you let go stays let go, whoever asked it. */
  const version = on ? fileKey(on.raw) : '';
  const doubts = JSON.stringify(on ? doubtsOf(on.raw) : []);
  const now = (id && known[id]) || {};
  const said = now.said ?? ahead.current.get(id)?.said;
  const latest = useRef({ id, doubts, said, error: now.error });
  latest.current = { id, doubts, said, error: now.error };

  const learn = (of: string, what: Known) =>
    inPlace(of === latest.current.id ? diff.current : null, () =>
      setKnown((o) => ({ ...o, [of]: { ...o[of], ...what } })),
    );
  /** What is stored, with what the author is not sure about now. Nothing goes to Claude. */
  const look = (raw: RawPr) => {
    const of = readKey(raw, reader);
    api.questions(raw, false, doubtsOf(raw), 'never').then(
      (q) => {
        const { id, said: old, error } = latest.current;
        // The same answer again would only draw the window again. An older one must not replace what Claude said since.
        if (of === id && !error && old && (JSON.stringify(old) === JSON.stringify(q) || (old.told && !q.told))) return;
        const what = { said: q, error: undefined };
        // Only questions change the diff, so only they need its place kept.
        if (q.questions.length || old?.questions.length) learn(of, what);
        else setKnown((o) => ({ ...o, [of]: { ...o[of], ...what } }));
      },
      (e) => learn(of, { error: String(e) }),
    );
  };
  /** Costs no drawing, and leaves no moment on the next PR in which its open questions are not known. */
  const lookAhead = () => {
    const at = pr ? ids.indexOf(pr.key) : -1;
    if (at < 0) return;
    const listed = shown.flatMap((s) => s.items.flatMap((i) => i.prs));
    for (const key of [ids[at + 1], ids[at - 1]]) {
      const p = has(listed.find((x) => x.key === key));
      const of = p && readKey(p.raw, reader);
      if (!of || known[of] || ahead.current.has(of)) continue;
      const doubts = doubtsOf(p.raw);
      // When this fails, it is looked up again on the PR itself, and says so there.
      api.questions(p.raw, false, doubts, 'never').then(
        (q) => {
          // You are there already. Only a state may change what is drawn: after a change React does not know of, it can
          // leave out the effects that wait for it.
          if (latest.current.id !== of) ahead.current.set(of, { said: q, doubts: JSON.stringify(doubts) });
          else if (!latest.current.said) learn(of, { said: q });
        },
        () => {},
      );
    }
  };
  useEffect(() => {
    if (on && (known[id] || ahead.current.get(id)?.doubts !== doubts)) look(on.raw);
    lookAhead();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each version of the code and of the author's doubts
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
  useEffect(() => {
    if (!due) return;
    const t = setTimeout(ask, STAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [due]);

  const ruled = useOdd(on, (change) => inPlace(diff.current, change));
  const claudes = said?.questions;
  const notes = (pr && drafts[pr.key]?.notes) || NO_NOTES;
  const asked = useMemo((): Raised[] => {
    const said = (claudes ?? []).map((q, i) => ({ ...q, id: `ask${i}` }));
    // Once the author reads it from the rule, Claude's question about it would only send it twice.
    const told = ruled.filter((r) => notes.some((n) => n.asks === nameOf(r) && n.text.trim()));
    const mine = ruled
      .filter((r) => told.includes(r) || !said.some((q) => covers(q, r)))
      .map((r) => ({ ...r, id: `odd${r.path}:${r.line}` }));
    // What is known at once comes first, and nothing comes in before the place where you are.
    return [
      ...mine.filter((r) => !r.late),
      ...said.filter((q) => !told.some((r) => covers(q, r))),
      ...mine.filter((r) => r.late),
    ];
  }, [claudes, ruled, notes]);
  const commit = pr && drafts[pr.key]?.commit;
  const stale = !!commit && commit !== pr.raw.headRefOid;
  /** Everything to answer here, each thing once: what Claude or a rule asked, and what Claude drafted. */
  const all = useMemo(() => toDoubts(asked, notes, fine[version] ?? [], stale), [asked, notes, fine, version, stale]);
  const places = pr?.reading?.places;
  // Kept while you answer, so that the diff is not drawn again for each answer.
  const standing = JSON.stringify(
    all.map(({ id, path, line, lines, question, asked }) => ({ id, path, line, lines, question, asked: !!asked })),
  );
  const stops = useMemo(() => stopsOf(JSON.parse(standing), places ?? []), [standing, places]);
  const setFine = (name: string, yes: boolean) =>
    setFines(({ [version]: old = [], ...rest }) => {
      const next = [...old.filter((x) => x !== name), ...(yes ? [name] : [])];
      return Object.fromEntries([...Object.entries(rest), [version, next] as const].slice(-KEPT));
    });
  const marks = finesOf(
    // What you think of a rule teaches Claude nothing.
    all.flatMap((d) => (d.asked && !d.odd && !d.note && !d.draft ? [d.asked] : [])),
    fine[version] ?? [],
  );
  return {
    /** The version of the PR that they are about. */
    of: version,
    all,
    stops,
    /** What is stored for this PR has been looked up. Until then the first place to go to can still change. */
    looked: !on || !!said || !!now.error,
    told: !!said?.told,
    lost: said?.lost ?? 0,
    /** When Claude began to write them. */
    since: now.since,
    writing: !!now.since || (wanted && !said?.told && !now.error),
    error: now.error,
    canAsk,
    ask,
    retry: () => {
      if (said) ask();
      else if (on) look(on.raw);
    },
    setFine,
    marks,
  };
}
