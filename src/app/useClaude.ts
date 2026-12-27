import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { isStack } from '../List';
import { fileKey, type RawPr } from '../model';
import { needsSecondRead, stackQuestion, type StackSaid } from '../reading';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';

export type ClaudeReads = ReturnType<typeof useClaude>;
/** What Claude reads while you work: stacks, a second look at the fast lane, and PRs you open unread. */
export function useClaude(ai: boolean, { items, me, setQueue, setGuestBrief }: QueueState, { pr }: Rows) {
  const [stacks, setStacks] = useState<Record<string, StackSaid>>({});
  // A stack is described once all of its PRs are read. The answer is stored, so asking again costs nothing.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!ai) return;
    for (const i of items.filter((x) => isStack(x) && x.prs.every((p) => p.reading))) {
      const text = stackQuestion(i.prs);
      if (asked.current.has(text)) continue;
      asked.current.add(text);
      api.stackBrief(text).then(
        (b) => setStacks((o) => ({ ...o, [i.id]: b.said })),
        () => {},
      );
    }
  }, [items, ai]);
  // One at a time, and only for a PR that would otherwise enter the fast lane. Each answer is stored for good.
  const checking = useRef(false);
  useEffect(() => {
    const todo = items.flatMap((i) => i.prs).filter(needsSecondRead);
    if (!ai || checking.current || !todo.length) return;
    checking.current = true;
    void (async () => {
      for (const p of todo)
        await api.secondRead(p.raw).then(
          (c) => setQueue((q) => q && { ...q, checks: { ...q.checks, [p.key]: c } }),
          () => {},
        );
      checking.current = false;
    })();
  }, [items, ai, setQueue]);
  const titles = useMemo(() => Object.fromEntries(Object.entries(stacks).map(([k, v]) => [k, v.title])), [stacks]);

  /** PRs you opened before Claude had read them, by version. */
  const [analyses, setAnalyses] = useState<Record<string, { since: number; error: string }>>({});
  const analyse = (raw: RawPr) => {
    const id = fileKey(raw);
    setAnalyses((o) => ({ ...o, [id]: { since: Date.now(), error: '' } }));
    api.brief(raw, raw.author?.login === me).then(
      (b) => {
        setGuestBrief((o) => ({ ...o, [id]: b }));
        setAnalyses(({ [id]: _, ...rest }) => rest);
      },
      (e) => setAnalyses((o) => ({ ...o, [id]: { since: 0, error: String(e) } })),
    );
  };
  const unread = ai && pr && !pr.reading && pr.raw.state === 'OPEN' && pr.files?.length ? pr.raw : undefined;
  const unreadId = unread && fileKey(unread);
  useEffect(() => {
    if (!unread || !me || analyses[fileKey(unread)]) return;
    // Moving quickly through the list should not start a read on every PR you pass.
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- one read for each version, so news about the same code must not start it again
    const t = setTimeout(() => analyse(unread), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [unreadId, me]);
  const analysis = unreadId ? analyses[unreadId] : undefined;
  return { ai, stacks, titles, unread, analysis, analyse };
}
