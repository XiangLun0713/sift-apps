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
import { type Known, readPr } from './read';
import { take } from './take';
import { useYes } from './useYes';

/** Answering one question after the other should pack the queue once. */
const SETTLE = 800;
const s = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

type Said = { told: boolean; questions: Question[] };
type Last = { at: number; came: number };
/** An answer that no longer fitted. `text` is what you typed on the phone, which is nowhere else any more. */
type Held = { id: string; pr: string; why: string; text: string };

const NOBODY: Known = {
  me: '',
  done: false,
  draft: undefined,
  fine: [],
  questions: [],
  guarded: false,
  allowed: false,
};

export type Phone = ReturnType<typeof usePhone>;
/** Keeps the queue packed while a phone is paired, and puts what a phone answered in your reviews. */
export function usePhone(sift: Sift) {
  const { queue, drafts, questions, claude, rows, guards } = sift;
  const { say } = sift.notices;
  const { items, doneNow, ready, me } = queue;
  const [state, setState] = useState<PhoneState>();
  const [last, setLast] = useSetting<Last | null>('phoneLast', null);
  /** Approving from the watch is off until you turn it on here. */
  const [allowed, setAllowed] = useSetting('watchApproves', false);
  /** Kept until you dismiss them. */
  const [held, setHeld] = useSetting<Held[]>('phoneHeld', []);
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
  const now = { items, doneNow, drafts: drafts.drafts, fine: questions.fine, me, allowed, hits: guards.hits };
  const latest = useRef(now);
  latest.current = now;
  const find = (key: string) => latest.current.items.flatMap((i) => i.prs).find((p) => p.key === key);
  const knownOf = useCallback((pr: Pr, { questions: asked }: Pick<Said, 'questions'>): Known => {
    const { doneNow: done, drafts: all, fine, me: you, allowed: may, hits } = latest.current;
    return {
      me: you,
      done: !!done[pr.key],
      draft: all[pr.key],
      fine: fine[fileKey(pr.raw)] ?? [],
      questions: asked,
      guarded: hits(pr).length > 0,
      allowed: may,
    };
  }, []);

  const questionsOf = useCallback(async ({ raw }: Pr): Promise<Said> => {
    const doubts = doubtsOf(raw);
    const id = `${fileKey(raw)} ${JSON.stringify(doubts)}`;
    const had = known.current.get(id);
    if (had) return had;
    const said = await api.questions(raw, false, doubts, 'never');
    known.current.set(id, said);
    return said;
  }, []);

  const on = !!state && (state.phones.length > 0 || !!state.pairing);
  // Questions written while you look at a PR belong in the bag too. Only real news packs again, so that walking down the
  // list costs nothing.
  const written = questions.told && rows.pr ? fileKey(rows.pr.raw) : '';
  useEffect(() => {
    if (!on) return known.current.clear();
    const old = [...known.current].filter(([id, was]) => written && !was.told && id.startsWith(`${written} `));
    if (!old.length) return;
    for (const [id] of old) known.current.delete(id);
    setLearnt((n) => n + 1);
  }, [on, written]);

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
      const back: Held[] = [];
      for (const a of came) {
        const pr = find(a.pr);
        const id = pr ? fileKey(pr.raw) : '';
        const what = take(a, pr, {
          done: !!now.doneNow[a.pr],
          draft: draftsNow[a.pr],
          fine: now.fine[id] ?? [],
          questions: pr ? (await questionsOf(pr)).questions : [],
        });
        if (what === 'same') continue;
        if ('held' in what) {
          back.push({ id: a.id, pr: a.pr, why: what.held, text: a.text.trim() });
          continue;
        }
        if (!pr) continue;
        if ('fine' in what) questions.setFineOf(id, what.fine, true);
        else {
          const note = { ...what.note, id: `note${a.id.replace(/\W/g, '')}` };
          const commit = pr.raw.headRefOid;
          const old = draftsNow[a.pr] ?? { verdict: 'COMMENT', notes: [], commit };
          draftsNow[a.pr] = { ...old, notes: [...old.notes, note] };
          drafts.change(a.pr, (d) => ({ ...d, notes: [...d.notes, note] }), commit);
        }
      }
      // Before the database lets go of the words. An answer can come by twice when that fails.
      if (back.length) holdBack(back);
      await api.phoneTook(came.map((a) => a.id));
      setLast({ at: Date.now(), came: came.length });
      const more = back.length ? ` ${back.length} held back, see Phone in Settings.` : '';
      say(`${s(came.length, 'answer')} came in from your phone.${more}`);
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

  const holdBack = (back: Held[]) =>
    setHeld((old) => [...old.filter((h) => !back.some((b) => b.id === h.id)), ...back]);
  useYes(sift, {
    knownOf: async (key) => {
      const pr = find(key);
      const said = pr ? (await questionsOf(pr)).questions : [];
      return { pr, known: pr ? knownOf(pr, { questions: said }) : NOBODY };
    },
    hold: (id, pr, why) => {
      holdBack([{ id, pr, why, text: '' }]);
      say('A yes from your watch was held back, see Phone in Settings.');
    },
  });

  useEffect(look, [look]);
  // An answer is looked at beside the queue, so it waits until that is there.
  useEffect(() => {
    if (!ready) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the ref always holds the newest one
    void collecting.current();
    const off = listen('phone', () => {
      look();
      void collecting.current();
    });
    return () => void off.then((f) => f());
  }, [ready, look]);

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
      const read = all.flatMap((p, i) => readPr(p, knownOf(p, said[i]!)) ?? []);
      await api.phonePack(prs, more, read);
      if (stop) return;
      setPacked({ prs: prs.length, questions: prs.reduce((n, p) => n + p.questions.length, 0), more });
      setWithout(all.filter((p, i) => !said[i]!.told && p.risk !== 'low'));
    };
    const t = setTimeout(() => pack().catch(say), SETTLE);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [
    on,
    ready,
    items,
    doneNow,
    drafts.drafts,
    questions.fine,
    questionsOf,
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- packed again once Claude wrote questions
    learnt,
    allowed,
    guards.hits,
    knownOf,
    say,
  ]);

  const does = (what: Promise<void>) => what.then(look, say);
  return {
    state,
    last,
    held,
    dismiss: (id: string) => setHeld((old) => old.filter((h) => h.id !== id)),
    packed,
    allowed,
    setAllowed,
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
          questions.learn(fileKey(raw), { said: await api.questions(raw, false, doubtsOf(raw), 'once') });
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
