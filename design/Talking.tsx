import { type ComponentProps, type ReactNode, useState } from 'react';
import { type Note, type Reply, TalkContext } from '../src/talk';

type Talk = ComponentProps<typeof TalkContext>['value'];
const nothing = () => {};

/** What Sift gives to every comment, with notes that are kept only here. */
export function Talking({
  notes: first = [],
  text = '',
  children,
}: {
  notes?: Note[];
  text?: string;
  children: ReactNode;
}) {
  const [notes, setNotes] = useState(first);
  const [reply, setReply] = useState<Reply | null>({ thread: 'thread', inList: false, text });
  const edit: Talk['edit'] = (id, change) => setNotes((all) => all.map((n) => (n.id === id ? { ...n, ...change } : n)));
  const talk: Talk = {
    ...{ canComment: true, tags: 'letters', stop: '', replies: {}, extras: [], near: ['kim'], apply: null },
    people: [
      { login: 'kim', name: 'Kim' },
      { login: 'robin', name: 'Robin' },
      { login: 'acme/payments', name: 'payments' },
    ],
    notes,
    reply,
    edit,
    decide: (keep, id) => edit(id, { keep }),
    typeReply: (now) => setReply((r) => r && { ...r, text: now }),
    codeOf: () => null,
    ...{ add: nothing, remove: nothing, startReply: nothing, sendReply: nothing, cancelReply: nothing },
    ...{ resolve: nothing, say: nothing, react: nothing },
  };
  return <TalkContext value={talk}>{children}</TalkContext>;
}
