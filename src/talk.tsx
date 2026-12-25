import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Extra } from './api';
import { Words } from './bits';
import type { TagStyle } from './config';
import { Key } from './Key';
import type { Person } from './mention';
import { Write } from './Write';

export const TAGS = { Q: 'Question', S: 'Suggestion', M: 'Handle in this PR', R: 'Must change' };
export type Tag = keyof typeof TAGS;
export type Side = 'LEFT' | 'RIGHT';
/** A comment. Without a path it is about the whole PR. One by Claude is posted only once you keep it; `was` is how it was drafted. */
export type Note = {
  id: string;
  path: string | null;
  line: number;
  side: Side;
  tag: Tag | null;
  text: string;
  by?: 'claude';
  keep?: boolean;
  was?: string;
  why?: string;
  /** The question it answers. Asking was the choice, so there is nothing left to keep or drop. */
  asks?: string;
};
export type Verdict = 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES';
/** `commit` is the code the notes were written on. */
export type Draft = {
  verdict: Verdict;
  notes: Note[];
  commit?: string;
  claude?: { dropped: { what: string; why: string }[]; unread: number };
};
export type Reply = { thread: string; inList: boolean; text: string };

/** What a tag adds in front of a posted comment. */
export const tagText = (tag: Tag | null, style: TagStyle) =>
  !tag || style === 'none' ? '' : style === 'letters' ? `[${tag}] ` : `${TAGS[tag]}: `;
/** A comment as GitHub gets it. */
export const posted = (n: Note, style: TagStyle) => `${tagText(n.tag, style)}${n.text.trim()}`;
/** A comment as Claude knows it, whatever style you post in. */
export const marked = (n: Note) => posted(n, 'letters');
export const written = (d: Draft | undefined) => d?.notes.filter((n) => n.text.trim() && (!n.by || n.keep)) ?? [];
export const undecided = (d: Draft | undefined) => d?.notes.filter((n) => n.by && n.keep === undefined) ?? [];
/** What goes to GitHub for a draft. */
export const toReview = (d: Draft, commit: string, style: TagStyle) => ({
  event: d.verdict,
  commit,
  body: written(d)
    .filter((n) => !n.path)
    .map((n) => posted(n, style))
    .join('\n\n'),
  comments: written(d)
    .filter((n) => n.path)
    .map((n) => ({ path: n.path!, line: n.line, side: n.side, body: posted(n, style) })),
});

type Waiting = { label: string; send(): Promise<unknown>; back(): void; timer: ReturnType<typeof setTimeout> };
export const UNDO_MS = 5000;

/** Holds each change for five seconds before GitHub hears of it. A new change sends the one before. */
export function useOutbox(fail: (what: string) => void) {
  const waiting = useRef<Waiting | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const send = useCallback(() => {
    const w = waiting.current;
    if (!w) return;
    clearTimeout(w.timer);
    waiting.current = null;
    setLabel(null);
    w.send().catch((e) => {
      w.back();
      fail(`${w.label} failed. ${e}`);
    });
  }, [fail]);
  const queue = useCallback(
    (next: Omit<Waiting, 'timer'>) => {
      send();
      waiting.current = { ...next, timer: setTimeout(send, UNDO_MS) };
      setLabel(next.label);
    },
    [send],
  );
  const undo = useCallback(() => {
    const w = waiting.current;
    if (!w) return;
    clearTimeout(w.timer);
    waiting.current = null;
    setLabel(null);
    w.back();
  }, []);
  /** Asked at this very moment, where `label` is as old as the last drawing. */
  const idle = useCallback(() => !waiting.current, []);
  return { label, idle, queue, undo };
}

type Talk = {
  canComment: boolean;
  tags: TagStyle;
  notes: Note[];
  stop: string;
  decide(keep: boolean, id: string): void;
  reply: Reply | null;
  replies: Record<string, string[]>;
  add(path: string | null, line: number, side: Side): void;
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

export function NoteCard({ id }: { id: string }) {
  const { notes, stop, tags, decide, edit, remove } = useTalk();
  const n = notes.find((x) => x.id === id);
  const choose = !!n?.by && !n.asks;
  const box = useRef<HTMLTextAreaElement>(null);
  const empty = useEffectEvent(() => !n?.text);
  useEffect(() => {
    if (empty()) box.current?.focus({ preventScroll: true });
  }, []);
  if (!n) return null;
  return (
    <div
      className={`card${n.path ? ` pin${n.side === 'LEFT' ? ' left' : ''}` : ''}${n.keep === false ? ' off' : ''}${stop === id ? ' at' : ''}`}
      id={n.id}
      data-stop
    >
      <div className="top">
        {(Object.keys(TAGS) as Tag[]).map((t) => (
          <button
            type="button"
            key={t}
            className="tag"
            aria-pressed={n.tag === t}
            title={`${TAGS[t]}${tagText(t, tags) ? `. Adds “${tagText(t, tags).trim()}” in front when posted` : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => edit(id, { tag: n.tag === t ? null : t })}
          >
            {t}
          </button>
        ))}
        <span className="sp" />
        <span className="dim">
          {n.asks ? 'To the author · ' : n.by ? 'Drafted · ' : ''}
          {n.path ? `line ${n.line}` : 'whole PR'}
        </span>
      </div>
      <div className="txt">
        {tagText(n.tag, tags) && <b className="mono">{tagText(n.tag, tags).trim()}</b>}
        <Write
          box={box}
          rows={1}
          value={n.text}
          placeholder="Your comment"
          aria-label="Comment"
          onText={(text) => edit(id, { text, ...(n.by ? { keep: true } : {}) })}
          onBlur={() => {
            if (!n.text.trim() && !choose) remove(id);
          }}
        />
      </div>
      {n.why && (
        <p className="because">
          <Words>{n.why}</Words>
        </p>
      )}
      <div className="bot">
        {choose ? (
          <>
            <button
              type="button"
              className={`btn sm${n.keep ? ' main' : ''}`}
              aria-pressed={n.keep === true}
              onClick={() => decide(true, id)}
            >
              Keep <Key id="keep" />
            </button>
            <button type="button" className="btn sm" aria-pressed={n.keep === false} onClick={() => decide(false, id)}>
              Drop <Key id="drop" />
            </button>
            <button type="button" className="btn sm bare" onClick={() => box.current?.focus()}>
              Edit <Key id="edit" />
            </button>
          </>
        ) : (
          <button type="button" className="btn sm bare" onClick={() => remove(id)}>
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

export function ReplyBox() {
  const { reply, typeReply, sendReply, cancelReply } = useTalk();
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div className="rep">
      <Write box={box} value={reply?.text ?? ''} placeholder="Reply" aria-label="Reply" onText={typeReply} />
      <div>
        <button type="button" className="btn sm main" disabled={!reply?.text.trim()} onClick={sendReply}>
          Reply <Key id="confirm" />
        </button>
        <button type="button" className="btn sm bare" onClick={cancelReply}>
          Cancel
        </button>
      </div>
    </div>
  );
}
