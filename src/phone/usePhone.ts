import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type PhoneState } from '../api';
import type { Question } from '../api/questions';
import type { Sift } from '../app/useSift';
import { ACTIVE, sortItems } from '../groups';
import { fileKey, type Pr } from '../model';
import { doubtsOf } from '../questions/stops';
import { keep } from '../same';
import { useSetting } from '../settings';
import { packPr } from './pack';
import { take } from './take';

/** Answering one question after the other should pack the queue once. */
const SETTLE = 800;
const s = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

type Said = { told: boolean; questions: Question[] };
type Last = { at: number; came: number; held: { pr: string; why: string }[] };

export type Phone = ReturnType<typeof usePhone>;
/** Keeps the queue packed while a phone is paired, and puts what a phone answered in your reviews. */
export function usePhone({ queue, drafts, questions, claude, rows, notices: { say } }: Sift) {
  const { items, doneNow, ready } = queue;
  const [state, setState] = useState<PhoneState>();
  const [last, setLast] = useSetting<Last | null>('phoneLast', null);
  const [packed, setPacked] = useState<{ prs: number; questions: number; more: number }>();
  /** The PRs that could have questions and have none yet. */
  const [without, setWithout] = useState<Pr[]>([]);
  const [asking, setAsking] = useState(0);
  /** What Claude has asked about each version of a PR, so that packing again asks nothing twice. */
  const known = useRef(new Map<string, Said>());
  const [learnt, setLearnt] = useState(0);
  const look = useCallback(() => {
    api.phoneState().then((next) => setState((old) => keep(old, next)), say);
  }, [say]);
  const latest = useRef({ items, doneNow, drafts: drafts.drafts, fine: questions.fine });
  latest.current = { items, doneNow, drafts: drafts.drafts, fine: questions.fine };

  const questionsOf = useCallback(async ({ raw }: Pr): Promise<Said> => {
    const doubts = doubtsOf(raw);
    const id = `${fileKey(raw)} ${JSON.stringify(doubts)}`;
    const had = known.current.get(id);
    if (had) return had;
    const said = await api.questions(raw, false, doubts, 'never');
    known.current.set(id, said);
    return said;
  }, []);

  // Questions written while you look at a PR belong in the bag too.
  const told = `${rows.pr ? fileKey(rows.pr.raw) : ''} ${questions.told}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: also for the next PR you look at
  useEffect(() => {
    if (!questions.told) return;
    for (const [id, was] of known.current) if (!was.told) known.current.delete(id);
    setLearnt((n) => n + 1);
  }, [told, questions.told]);

  const busy = useRef(false);
  const again = useRef(false);
  const collect = async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      const came = await api.phoneAnswers();
      if (!came.length) return;
      const now = latest.current;
      const draftsNow = { ...now.drafts };
      const held: Last['held'] = [];
      for (const a of came) {
        const pr = now.items.flatMap((i) => i.prs).find((p) => p.key === a.pr);
        const id = pr ? fileKey(pr.raw) : '';
        const what = take(a, pr, {
          done: !!now.doneNow[a.pr],
          draft: draftsNow[a.pr],
          fine: now.fine[id] ?? [],
          questions: pr ? (await questionsOf(pr)).questions : [],
        });
        if (what === 'same' || !pr) continue;
        if ('held' in what) held.push({ pr: a.pr, why: what.held });
        else if ('fine' in what) questions.setFineOf(id, what.fine, true);
        else {
          const note = { ...what.note, id: `note${a.id.replace(/\W/g, '')}` };
          const commit = pr.raw.headRefOid;
          const old = draftsNow[a.pr] ?? { verdict: 'COMMENT', notes: [], commit };
          draftsNow[a.pr] = { ...old, notes: [...old.notes, note] };
          drafts.change(a.pr, (d) => ({ ...d, notes: [...d.notes, note] }), commit);
        }
      }
      await api.phoneTook(came.map((a) => a.id));
      setLast({ at: Date.now(), came: came.length, held });
      const back = held.length ? ` ${held.length} held back, see Phone in Settings.` : '';
      say(`${s(came.length, 'answer')} came in from your phone.${back}`);
    } catch (e) {
      say(e);
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        void collect();
      }
    }
  };
  const collecting = useRef(collect);
  collecting.current = collect;

  useEffect(look, [look]);
  // An answer is looked at beside the queue, so it waits until that is there.
  useEffect(() => {
    if (!ready) return;
    void collecting.current();
    const off = listen('phone', () => {
      look();
      void collecting.current();
    });
    return () => void off.then((f) => f());
  }, [ready, look]);

  const on = !!state && (state.phones.length > 0 || !!state.pairing);
  // biome-ignore lint/correctness/useExhaustiveDependencies: packed again once Claude wrote questions
  useEffect(() => {
    if (!on || !ready) return;
    let stop = false;
    const pack = async () => {
      const all = sortItems(
        items.filter((i) => ACTIVE.includes(i.group)),
        'suggested',
      )
        .flatMap((i) => i.prs)
        .filter((p) => !doneNow[p.key]);
      const said = await Promise.all(all.map(questionsOf));
      if (stop) return;
      const asked = (key: string, name: string) => !!drafts.drafts[key]?.notes.some((n) => n.asks === name);
      const prs = all.flatMap((p, i) => {
        const fine = questions.fine[fileKey(p.raw)] ?? [];
        return packPr(p, said[i]!.questions, (name) => fine.includes(name) || asked(p.key, name)) ?? [];
      });
      const more = said.filter((q) => !q.questions.length).length;
      await api.phonePack(prs, more);
      if (stop) return;
      setPacked({ prs: prs.length, questions: prs.reduce((n, p) => n + p.questions.length, 0), more });
      setWithout(all.filter((p, i) => !said[i]!.told && p.risk !== 'low'));
    };
    const t = setTimeout(() => pack().catch(say), SETTLE);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [on, ready, items, doneNow, drafts.drafts, questions.fine, questionsOf, learnt, say]);

  const does = (what: Promise<void>) => what.then(look, say);
  return {
    state,
    last,
    packed,
    without: claude.ai ? without.length : 0,
    asking,
    certificate: () => does(api.phoneCertificate()),
    code: () => does(api.phoneCode()),
    unpair: (id: number) => does(api.phoneUnpair(id)),
    /** One read by Claude for each PR, so only when you press it. */
    askAll: async () => {
      if (asking) return;
      try {
        for (const [i, { raw }] of without.entries()) {
          setAsking(without.length - i);
          await api.questions(raw, false, doubtsOf(raw), 'once');
        }
      } catch (e) {
        say(e);
      }
      setAsking(0);
      for (const [id, was] of known.current) if (!was.told) known.current.delete(id);
      setLearnt((n) => n + 1);
    },
  };
}
