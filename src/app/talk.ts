import { type ContextType, useState } from 'react';
import type { Extra } from '../api';
import { steady } from '../same';
import type { Note, TalkContext } from '../talk';
import type { Sift } from './useSift';

type Talk = ContextType<typeof TalkContext>;
const NO_EXTRAS: Extra[] = [];
const NO_NOTES: Note[] = [];

/** What the comments in the diff and the brief need. The same object until it says something new, because every file draws again for a new one. */
export function useTalkOf(sift: Sift): Talk {
  const [give] = useState(() => steady<Talk>());
  return give(talkOf(sift));
}

function talkOf({ config, notices, pane, own, remarks, threads, review, answers }: Sift): Talk {
  return {
    people: threads.people,
    near: threads.near,
    say: notices.say,
    extras: remarks.extras?.all ?? NO_EXTRAS,
    react: remarks.react,
    apply: own.acts ? threads.applySuggestion : null,
    canComment: review.writes && !review.stale,
    tags: config.tags,
    notes: review.draft?.notes ?? NO_NOTES,
    stop: pane.stop,
    decide: answers.decide,
    reply: threads.reply,
    replies: threads.replies,
    add: review.add,
    codeOf: review.codeOf,
    startReply: threads.startReply,
    sendReply: threads.sendReply,
    resolve: threads.resolve,
    edit: review.edit,
    remove: review.remove,
    typeReply: (text) => threads.setReply((o) => o && { ...o, text }),
    cancelReply: () => threads.setReply(null),
  };
}
