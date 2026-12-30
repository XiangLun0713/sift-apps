import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { by, why } from '../ai/services';
import { api } from '../api';
import { keyLabel, lettersOn } from '../keys';
import { called, fileKey } from '../model';
import { restand, toAsk, toNotes } from '../review';
import type { Drafts } from './useDrafts';
import type { Notices } from './useNotices';
import type { QueueState } from './useQueue';
import type { Review } from './useReview';
import type { Rows } from './useRows';

/** `again` when it checks a draft against new code, and not when it writes one. */
export type Work = { step: string; again: boolean; since: number; run: string };
export type Drafting = ReturnType<typeof useDrafting>;
/** Reviews that Claude drafts in the background, so you can go on with other PRs. */
export function useDrafting(
  ai: boolean,
  { done }: QueueState,
  { pr, selected }: Rows,
  { change }: Drafts,
  { draft, writes, stale }: Review,
  { say, setProblem, quiet }: Notices,
) {
  /** PRs that Claude is drafting right now, with the step it is on. */
  const [drafting, setDrafting] = useState<Record<string, Work>>({});
  useEffect(() => {
    const off = listen<{ run: string; name: string; step: string }>(
      'drafting',
      ({ payload: p }) =>
        p && setDrafting((o) => (o[p.name]?.run === p.run ? { ...o, [p.name]: { ...o[p.name]!, step: p.step } } : o)),
    );
    return () => void off.then((f) => f());
  }, []);
  const latest = useRef({ selected, done, quiet });
  latest.current = { selected, done, quiet };
  /** The work that counts for each PR. What comes from one that you stopped is let go. */
  const counts = useRef<Record<string, Work>>({});
  const work = <T>(key: string, again: boolean, ask: (run: string) => Promise<T>, take: (said: T) => string) => {
    setProblem('');
    const mine = { step: 'Starting', again, since: Date.now(), run: `${key} ${Date.now()}` };
    counts.current[key] = mine;
    const stands = () => counts.current[key] === mine;
    setDrafting((o) => ({ ...o, [key]: mine }));
    ask(mine.run)
      .then(
        (said) => {
          if (!stands()) return;
          const m = take(said);
          if (latest.current.selected === key) say(m);
          // The list marks that PR, so it need not come between you and this one.
          else if (!latest.current.quiet) say(`${called(key)}: ${m}`);
        },
        (e) => stands() && setProblem(`The draft of ${called(key)} failed. ${e}`),
      )
      .finally(() => stands() && letGo(key));
  };
  const letGo = (key: string) => {
    delete counts.current[key];
    setDrafting(({ [key]: _, ...rest }) => rest);
  };
  const stopDraft = () => {
    const now = pr && drafting[pr.key];
    if (!now) return;
    letGo(pr.key);
    api.stopDraft(pr.raw, now.run).catch(setProblem);
    say(now.again ? 'Stopped. Your draft is as it was' : 'Stopped. No comment was drafted');
  };
  const startDraft = () => {
    if (!pr?.files || !writes || drafting[pr.key]) return;
    // Your own comments only move to the new code, which needs no Claude.
    const moves = !!draft && stale && !toAsk(draft).length;
    if (!ai && !moves) return say(why('review'));
    const { key, raw, files: now } = pr;
    const commit = raw.headRefOid;
    if (draft && stale) {
      const asked = toAsk(draft);
      return work(
        key,
        true,
        (run) =>
          Promise.all([
            api.filesAt(raw, draft.commit!),
            asked.length
              ? api.recheck(
                  raw,
                  run,
                  asked.map((n) => ({ path: n.path!, line: n.line, text: n.text })),
                )
              : null,
          ]),
        ([before, again]) => {
          const { fixed } = restand(draft, asked, again, before, now, commit);
          change(key, (d) => restand(d, asked, again, before, now, commit).draft, commit);
          return fixed
            ? `${fixed} ${fixed === 1 ? 'comment is' : 'comments are'} dealt with, the rest still stand`
            : 'Every comment still stands';
        },
      );
    }
    if (draft?.claude) return say('This code is already drafted');
    work(
      key,
      false,
      (run) => api.draftReview(raw, run),
      (said) => {
        if (latest.current.done[fileKey(raw)]) return 'drafted, but you have already reviewed it';
        const notes = toNotes(said, now, `note${Date.now().toString(36)}`);
        change(
          key,
          (d) => ({
            ...d,
            commit,
            notes: [...d.notes, ...notes],
            claude: { dropped: said.dropped, unread: said.unread.length },
          }),
          commit,
        );
        return notes.length
          ? `${notes.length} ${notes.length === 1 ? 'comment' : 'comments'} drafted. ${lettersOn() ? `At each place, ${keyLabel('keep')} tells the author and ${keyLabel('drop')} lets it go.` : 'They stand in the code.'}`
          : `${by('review')} found nothing to raise`;
      },
    );
  };
  return { drafting, now: pr && drafting[pr.key], startDraft, stopDraft };
}
