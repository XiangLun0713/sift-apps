import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { isStack } from '../List';
import type { RawPr } from '../model';
import { needsSecondRead, stackQuestion, type StackSaid } from '../reading';
import { type QueueState, readKey } from './useQueue';
import type { Rows } from './useRows';

const NONE: Record<string, StackSaid> = {};

export type ClaudeReads = ReturnType<typeof useClaude>;
/** What your AI reads while you work: stacks, a second look at the fast lane, and PRs you open unread. */
export function useClaude(
  ai: boolean,
  reader: string,
  { items, me, setQueue, setGuestBrief }: QueueState,
  { pr }: Rows,
) {
  const [all, setAll] = useState<Record<string, Record<string, StackSaid>>>({});
  const stacks = all[reader] ?? NONE;
  // A stack is described once all of its PRs are read. The answer is stored, so asking again costs nothing.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!ai) return;
    for (const i of items.filter((x) => isStack(x) && x.prs.every((p) => p.reading))) {
      const text = stackQuestion(i.prs);
      const once = `${reader} ${text}`;
      if (asked.current.has(once)) continue;
      asked.current.add(once);
      api.stackBrief(text).then(
        (b) => setAll((o) => ({ ...o, [reader]: { ...o[reader], [i.id]: b.said } })),
        () => {},
      );
    }
  }, [items, ai, reader]);
  // One at a time, and only for a PR that would otherwise enter the fast lane. Each answer is stored for good.
  const checking = useRef<{ reader: string }>(undefined);
  useEffect(() => {
    const todo = items.flatMap((i) => i.prs).filter(needsSecondRead);
    if (!ai || checking.current?.reader === reader || !todo.length) return;
    const mine = { reader };
    checking.current = mine;
    void (async () => {
      for (const p of todo) {
        // Another one reads now, and began its own round.
        if (checking.current !== mine) return;
        await api.secondRead(p.raw).then(
          // After a swap it is the word of another, and must not let the PR into the fast lane.
          (c) => setQueue((q) => (q && (q.by ?? '') === reader ? { ...q, checks: { ...q.checks, [p.key]: c } } : q)),
          () => {},
        );
      }
      if (checking.current === mine) checking.current = undefined;
    })();
  }, [items, ai, reader, setQueue]);
  const titles = useMemo(() => Object.fromEntries(Object.entries(stacks).map(([k, v]) => [k, v.title])), [stacks]);

  /** PRs you opened before Claude had read them, by version. */
  const [analyses, setAnalyses] = useState<Record<string, { since: number; error: string }>>({});
  const analyse = (raw: RawPr) => {
    const id = readKey(raw, reader);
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
  const unreadId = unread && readKey(unread, reader);
  useEffect(() => {
    if (!unread || !me || analyses[readKey(unread, reader)]) return;
    // Moving quickly through the list should not start a read on every PR you pass.
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- one read for each version, so news about the same code must not start it again
    const t = setTimeout(() => analyse(unread), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [unreadId, me]);
  const analysis = unreadId ? analyses[unreadId] : undefined;
  return { ai, stacks, titles, unread, analysis, analyse };
}
