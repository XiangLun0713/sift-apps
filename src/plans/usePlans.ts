import { useCallback, useEffect, useState } from 'react';
import { api, type Issue, type Place, type Reviewer } from '../api';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { called } from '../model';
import { askedBefore } from '../open/branch';
import { keep } from '../same';
import { rowOf } from '../shell/slots';
import { answerOf, bodyOf, type Lines, nameOfPlace, NO_LINES, type Plan, planOf, type Say } from './plan';

export const ID = 'plans';
type Draft = Lines & { title: string; to?: Place; asked: Reviewer[] };
const EMPTY: Draft = { ...NO_LINES, title: '', asked: [] };
const SAID: Record<Say, string> = { yes: 'you said yes', simpler: 'you said simpler', no: 'you said no' };

export type Plans = ReturnType<typeof usePlans>;
/** Ideas that are asked about before there is code: the ones you answer, and your own. */
export function usePlans({ queue, rows, moves, sheet, notices }: Sift) {
  const { me, checked } = queue;
  const { say, setProblem, outbox } = notices;
  const [found, setFound] = useState<{ asked: Issue[]; mine: Issue[] }>({ asked: [], mine: [] });
  const [draft, setDraft] = useState<Draft>(EMPTY);
  /** A plan of yours on its way to GitHub. */
  const [asking, setAsking] = useState(false);
  const [places, setPlaces] = useState<Place[] | string>();
  /** What you did to a plan, until GitHub shows it. */
  const [done, setDone] = useState<Record<string, string>>({});
  const [words, setWords] = useState<Record<string, string>>({});

  const load = useCallback(() => api.plans().then((next) => setFound((old) => keep(old, next)), say), [say]);
  useEffect(() => {
    if (me) void load();
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- again after each check with GitHub
  }, [me, checked, load]);
  const plans = (all: Issue[]) => all.map((i) => planOf(i, me)).filter((p) => p !== null);
  const mine = plans(found.mine);
  const toAnswer = plans(found.asked).filter((p) => !p.answers.some((a) => a.who === me));

  const writing = sheet.panel === sheetOf(ID);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- asked when the sheet opens, and again after a refusal
    if (writing && !Array.isArray(places)) api.planRepos().then(setPlaces, (e) => setPlaces(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [writing]);
  const { selected, setSelected } = rows;
  const at = (all: Plan[]) => all.find((p) => rowOf(ID, p.key) === selected);
  const gone = !!selected?.startsWith(rowOf(ID, '')) && !at([...toAnswer, ...mine]);
  useEffect(() => {
    if (gone) setSelected(null);
  }, [gone, setSelected]);

  const act = (p: Plan, label: string, after: string, send: () => Promise<void>) => {
    if (done[p.key]) return;
    const drop = () => setDone(({ [p.key]: _, ...rest }) => rest);
    setProblem('');
    setDone((o) => ({ ...o, [p.key]: after }));
    outbox.queue({ label, back: drop, send: () => send().then(() => void load().finally(drop)) });
  };
  const to = draft.to ?? (Array.isArray(places) ? places[0] : undefined);
  const complete = !!to && [draft.title, draft.problem, draft.helps, draft.simpler].every((t) => t.trim());
  const raws = queue.mine.flatMap((i) => i.prs.map((p) => p.raw));
  return {
    toAnswer,
    mine,
    /** The plan of someone else you are on, while you can still answer it. */
    open: at(toAnswer.filter((p) => !done[p.key])),
    doneTo: (p: Plan) => done[p.key],
    wordsFor: (p: Plan) => words[p.key] ?? '',
    setWords: (p: Plan, text: string) => setWords((o) => ({ ...o, [p.key]: text })),
    answer: (p: Plan, how: Say) =>
      act(p, `Answering ${called(p.key)}`, SAID[how], () =>
        api.answerPlan(p.at, p.body, answerOf(how, words[p.key] ?? '')),
      ),
    takeBack: (p: Plan) => act(p, `Closing ${called(p.key)}`, 'taken back', () => api.takeBackPlan(p.at)),
    draft,
    to,
    places,
    canAsk: complete && !asking,
    change: (d: Partial<Draft>) => setDraft((o) => ({ ...o, ...d })),
    /** An issue can only be given to people, not to a team. */
    suggested: to
      ? askedBefore({ ...to, branch: '' }, raws, me).filter(
          (r) => !r.team && !draft.asked.some((x) => x.name === r.name),
        )
      : [],
    write: () => sheet.setPanel(sheetOf(ID)),
    ask: () => {
      if (!to || !complete || asking) return;
      const title = draft.title.trim();
      const plan = { title, body: bodyOf(draft), people: draft.asked.map((r) => r.name) };
      sheet.setPanel(null);
      setProblem('');
      setAsking(true);
      outbox.queue({
        label: `Asking about "${title}" in ${nameOfPlace(to)}`,
        back: () => setAsking(false),
        send: () =>
          api.askPlan(to, plan).then(({ number, warning }) => {
            setAsking(false);
            setDraft({ ...EMPTY, to });
            if (warning) setProblem(warning);
            else say(`Asked as #${number}`);
            void load();
          }),
      });
    },
    go: (p: Plan) => {
      rows.setView(p.own ? 'mine' : 'queue');
      moves.select(rowOf(ID, p.key));
    },
  };
}
