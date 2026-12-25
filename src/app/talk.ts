import type { ContextType } from 'react';
import type { Extra } from '../api';
import type { TalkContext } from '../talk';
import type { Sift } from './useSift';

const NO_EXTRAS: Extra[] = [];

/** What the comments in the diff and the brief need, wherever they stand. */
export function talkOf({
  config,
  notices,
  pane,
  own,
  remarks,
  threads,
  review,
}: Sift): ContextType<typeof TalkContext> {
  return {
    people: threads.people,
    near: threads.near,
    say: notices.say,
    extras: remarks.extras?.all ?? NO_EXTRAS,
    react: remarks.react,
    apply: own.acts ? threads.applySuggestion : null,
    canComment: review.writes && !review.stale,
    tags: config.tags,
    notes: review.draft?.notes ?? [],
    stop: pane.stop,
    decide: review.decide,
    reply: threads.reply,
    replies: threads.replies,
    add: review.add,
    startReply: threads.startReply,
    sendReply: threads.sendReply,
    resolve: threads.resolve,
    edit: review.edit,
    remove: review.remove,
    typeReply: (text) => threads.setReply((o) => o && { ...o, text }),
    cancelReply: () => threads.setReply(null),
  };
}
