import { useEffect, useMemo, useState } from 'react';
import { api, type Extra, refOf } from '../api';
import type { Person } from '../mention';
import { keep } from '../same';
import type { Reply } from '../talk';
import type { Notices } from './useNotices';
import type { Own } from './useOwn';
import type { QueueState } from './useQueue';
import type { Reading } from './useReading';
import type { RemarkState } from './useRemarks';
import type { Rows } from './useRows';

export type Threads = ReturnType<typeof useThreads>;
/** The threads on lines of code: answering, resolving, and taking a suggestion into your own PR. */
export function useThreads(
  { checked, me, setResolved }: QueueState,
  { pr }: Rows,
  { reveal, unfold }: Reading,
  { acts }: Own,
  { extras }: RemarkState,
  { say, outbox }: Notices,
) {
  const [reply, setReply] = useState<Reply | null>(null);
  const [replies, setReplies] = useState<Record<string, string[]>>({});
  const [people, setPeople] = useState<Person[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: news from GitHub can bring people you have not met
  useEffect(() => {
    api.people().then(
      (p) => {
        if (p.length) setPeople((old) => keep(old, p));
      },
      () => {},
    );
  }, [checked]);
  const near = useMemo(() => {
    if (!pr) return [];
    return [
      ...new Set(
        [
          pr.author,
          ...pr.raw.reviewThreads.nodes.flatMap((t) => t.comments.nodes.map((c) => c.author?.login)),
          ...pr.raw.latestReviews.nodes.map((r) => r.author?.login),
          ...(extras?.remarks.filter((r) => !r.bot).map((r) => r.who) ?? []),
        ].filter((x) => x !== undefined && x !== me) as string[],
      ),
    ];
  }, [pr, extras, me]);
  const threadOf = (id: string) => pr?.raw.reviewThreads.nodes.find((x) => x.id === id);
  const onThread = (id: string) => {
    unfold(threadOf(id)?.path);
    reveal(id, (found) => {
      if (!found) say('That comment is not on a line in this diff');
    });
  };
  const startReply = (thread: string) => {
    const t = threadOf(thread);
    if (!t) return;
    unfold(t.path);
    // The box opens at the line, or in the list when the diff does not show that line.
    reveal(thread, (found) => setReply({ thread, inList: !found, text: '' }));
  };
  const sendReply = () => {
    if (!pr || !reply?.text.trim()) return;
    const { thread, text: body } = reply;
    const was = reply;
    const drop = () =>
      setReplies(({ [thread]: all = [], ...rest }) =>
        all.length > 1 ? { ...rest, [thread]: all.slice(0, -1) } : rest,
      );
    setReplies((o) => ({ ...o, [thread]: [...(o[thread] ?? []), body.trim()] }));
    setReply(null);
    outbox.queue({
      label: 'Sending your reply',
      send: () =>
        api
          .reply(refOf(pr.raw), thread, body.trim())
          .then(() => api.checkNow())
          .then(drop),
      back: () => {
        drop();
        setReply(was);
      },
    });
  };
  const resolve = (thread: string) => {
    if (!pr) return;
    setResolved((o) => [...o, thread]);
    outbox.queue({
      label: 'Resolving the thread',
      send: () => api.resolve(refOf(pr.raw), thread),
      back: () => setResolved((o) => o.filter((x) => x !== thread)),
    });
  };
  const applySuggestion = (e: Extra) => {
    if (!pr || !acts || !e.change) return;
    const { raw } = pr;
    const { text } = e.change;
    setResolved((o) => [...o, e.thread]);
    const back = () => setResolved((o) => o.filter((x) => x !== e.thread));
    outbox.queue({
      label: 'Committing the suggested change',
      back,
      send: () =>
        api.applySuggestion(refOf(raw), e.id, raw.headRefOid, text).then(() => {
          say('Committed to your branch');
          void api.checkNow().catch(say);
        }),
    });
  };
  return { reply, setReply, replies, people, near, onThread, startReply, sendReply, resolve, applySuggestion };
}
