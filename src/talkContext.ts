import { createContext, useContext } from 'react';
import type { Extra } from './api';
import type { TagStyle } from './config';
import type { Person } from './mention';
import type { More, Note, Reply, Side } from './talk';

/** What comments need of the rest of Sift. By itself, so that the box to write in needs no comment. */
type Talk = {
  canComment: boolean;
  tags: TagStyle;
  notes: Note[];
  stop: string;
  decide(keep: boolean, id: string): void;
  reply: Reply | null;
  replies: Record<string, string[]>;
  add(path: string | null, line: number, side: Side, more?: More): void;
  /** The code a comment is about, as it is now. Null when there is none to suggest a change to. */
  codeOf(note: Note): string | null;
  edit(id: string, change: Partial<Note>): void;
  remove(id: string): void;
  startReply(thread: string): void;
  typeReply(text: string): void;
  sendReply(): void;
  cancelReply(): void;
  resolve(thread: string): void;
  people: Person[];
  near: string[];
  say(m: unknown): void;
  extras: Extra[];
  react(comment: string, content: string): void;
  apply: ((e: Extra) => void) | null;
};
export const TalkContext = createContext<Talk>(null!);
export const useTalk = () => useContext(TalkContext);
