import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { keyLabel } from '../keys';
import { called, fileKey } from '../model';
import { restand, suggested, toAsk, toNotes } from '../review';
import type { Drafts } from './useDrafts';
import type { Notices } from './useNotices';
import type { QueueState } from './useQueue';
import type { Review } from './useReview';
import type { Rows } from './useRows';

/** How far along each step of a draft is. The two reads take nearly all of the time. */
const STEPS: Record<string, number> = {
  'Getting the code': 0.06,
  'Reading the code': 0.14,
  'Checking each finding': 0.6,
  'Writing in your tone': 0.92,
  'Getting the new code': 0.1,
  'Checking your draft again': 0.3,
};
export type Drafting = ReturnType<typeof useDrafting>;
/** Reviews that Claude drafts in the background, so you can go on with other PRs. */
export function useDrafting(
  ai: boolean,
  { done }: QueueState,
  { pr, selected }: Rows,
  { change }: Drafts,
  { draft, writes, stale }: Review,
  { say, setProblem }: Notices,
) {
  /** PRs that Claude is drafting right now, with the step it is on. */
  const [drafting, setDrafting] = useState<Record<string, string>>({});
  useEffect(() => {
    const off = listen<{ name: string; step: string }>(
      'drafting',
      ({ payload: p }) => p && setDrafting((o) => (p.name in o ? { ...o, [p.name]: p.step } : o)),
    );
    return () => void off.then((f) => f());
  }, []);
  const latest = useRef({ selected, done });
  latest.current = { selected, done };
  const work = (key: string, job: () => Promise<string>) => {
    setProblem('');
    setDrafting((o) => ({ ...o, [key]: 'Starting' }));
    job()
      .then(
        (m) => say(latest.current.selected === key ? m : `${called(key)}: ${m}`),
        (e) => setProblem(`The draft of ${called(key)} failed. ${e}`),
      )
      .finally(() => setDrafting(({ [key]: _, ...rest }) => rest));
  };
  const startDraft = () => {
    if (!pr?.files || !writes || drafting[pr.key]) return;
    if (!ai) return say('Claude is off in Settings');
    const { key, raw, files: now } = pr;
    const commit = raw.headRefOid;
    if (draft && stale) {
      const asked = toAsk(draft);
      return work(key, async () => {
        const [before, again] = await Promise.all([
          api.filesAt(raw, draft.commit!),
          asked.length
            ? api.recheck(
                raw,
                asked.map((n) => ({ path: n.path!, line: n.line, text: n.text })),
              )
            : null,
        ]);
        const { fixed } = restand(draft, asked, again, before, now, commit);
        change(key, (d) => restand(d, asked, again, before, now, commit).draft, commit);
        return fixed
          ? `${fixed} ${fixed === 1 ? 'comment is' : 'comments are'} dealt with, the rest still stand`
          : 'Every comment still stands';
      });
    }
    if (draft?.claude) return say('This code is already drafted');
    work(key, async () => {
      const said = await api.draftReview(raw);
      if (latest.current.done[fileKey(raw)]) return 'drafted, but you have already reviewed it';
      const notes = toNotes(said, now, `note${Date.now().toString(36)}`);
      change(
        key,
        (d) => ({
          ...d,
          commit,
          verdict: d.notes.length && !notes.length ? d.verdict : suggested(notes),
          notes: [...d.notes, ...notes],
          claude: { dropped: said.dropped, unread: said.unread.length },
        }),
        commit,
      );
      return notes.length
        ? `${notes.length} ${notes.length === 1 ? 'comment' : 'comments'} to check. ${keyLabel('keep')} or ${keyLabel('drop')} takes you to the first.`
        : 'Claude found nothing to raise';
    });
  };
  const step = pr && drafting[pr.key];
  return { drafting, step, far: (step && STEPS[step]) || 0.02, startDraft };
}
