import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Extra } from './api';
import { Words } from './bits';
import type { TagStyle } from './config';
import { Key } from './Key';
import type { Person } from './mention';
import { sayLines, suggests, withSuggestion } from './several/span';
import { undoMs } from './shell/undo';
import { Write } from './Write';

export const TAGS = { Q: 'Question', S: 'Suggestion', M: 'Handle in this PR', R: 'Must change' };
export type Tag = keyof typeof TAGS;
export type Side = 'LEFT' | 'RIGHT';
/** A comment. Without a path it is about the whole PR. One by Claude is posted only once you keep it; `was` is how it was drafted. */
export type Note = {
  id: string;
  path: string | null;
  /** The first of its lines, when it is about more than one. `line` is the last, and 0 when it is about the whole file. */
  start?: number;
  line: number;
  side: Side;
  tag: Tag | null;
  text: string;
  by?: 'claude';
  keep?: boolean;
  was?: string;
  why?: string;
  /** The question it answers, or the drafted comment that your own words here take the place of. */
  asks?: string;
  /** The wording of the question that was answered together with this one of Claude. */
  about?: string;
};
export type Verdict = 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES';
/** `commit` is the code the notes were written on. */
export type Draft = {
  verdict: Verdict;
  /** You picked the verdict yourself. Without it nothing goes out. */
  chosen?: boolean;
  notes: Note[];
  commit?: string;
  claude?: { dropped: { what: string; why: string }[]; unread: number };
};
export type Reply = { thread: string; inList: boolean; text: string };

/** What a tag adds in front of a posted comment. */
export const tagText = (tag: Tag | null, style: TagStyle) =>
  !tag || style === 'none' ? '' : style === 'letters' ? `[${tag}] ` : `${TAGS[tag]}: `;
/** A comment as GitHub gets it. */
export const posted = (n: Note, style: TagStyle) => {
  const text = n.text.trim();
  const tag = tagText(n.tag, style);
  // Code only counts as code when it starts on a line of its own.
  return tag && /^[`~]{3}/.test(text) ? `${tag.trim()}\n\n${text}` : tag + text;
};
/** A comment as Claude knows it, whatever style you post in. */
export const marked = (n: Note) => posted(n, 'letters');
export const written = (d: Draft | undefined) => d?.notes.filter((n) => n.text.trim() && (!n.by || n.keep)) ?? [];
/** What Claude drafted and you have not answered. Your own words in its place are an answer. */
export const undecided = (d: Draft | undefined) =>
  d?.notes.filter(
    (n) => n.by && n.keep === undefined && !d.notes.some((own) => own.asks === n.id && own.text.trim()),
  ) ?? [];
/** What goes to GitHub for a draft. */
export const toReview = (d: Draft, commit: string, style: TagStyle) => ({
  event: d.verdict,
  commit,
  body: written(d)
    .filter((n) => !n.path)
    .map((n) => posted(n, style))
    .join('\n\n'),
  comments: written(d)
    .filter((n) => n.path && n.line)
    .map((n) => ({
      path: n.path!,
      ...(n.start ? { start_line: n.start, start_side: n.side } : {}),
      line: n.line,
      side: n.side,
      body: posted(n, style),
    })),
  files: written(d)
    .filter((n) => n.path && !n.line)
    .map((n) => ({ path: n.path!, body: posted(n, style) })),
});

/**
 * `pr` is there when this is a decision about it. Its button then stays down until it has left. `again` is there when it can
 * be tried once more as it was.
 */
type Change = { label: string; pr?: string; send(): Promise<unknown>; back(): void; again?(): void };
type Waiting = Change & { at: number; ms: number; timer: ReturnType<typeof setTimeout> };
/** A change waits this long at most for the one before it, so that a slow one can't hold up the rest. */
const TURN_MS = 10_000;

/**
 * Holds each change for its own time to undo, five seconds or the longer one you chose, before GitHub hears of it, also when more follow. They leave in the order
 * you made them. Undo takes back the newest that still waits.
 */
export function useOutbox(fail: (what: string, again?: () => void) => void) {
  const waiting = useRef<Waiting[]>([]);
  const sent = useRef<Promise<unknown>>(Promise.resolve());
  const [all, setAll] = useState<Waiting[]>([]);
  const [leaving, setLeaving] = useState(0);
  const show = useCallback((next: Waiting[]) => {
    waiting.current = next;
    setAll(next);
  }, []);
  const queue = useCallback(
    (change: Change) => {
      const send = () => {
        show(waiting.current.filter((x) => x !== w));
        setLeaving((n) => n + 1);
        const turn = Promise.race([sent.current, new Promise((r) => setTimeout(r, TURN_MS))]);
        sent.current = turn
          .then(change.send)
          .catch((e) => {
            change.back();
            fail(`${change.label} failed. ${e}`, change.again);
          })
          .finally(() => setLeaving((n) => n - 1));
      };
      const ms = undoMs();
      const w: Waiting = { ...change, at: Date.now(), ms, timer: setTimeout(send, ms) };
      show([...waiting.current, w]);
    },
    [fail, show],
  );
  const drop = useCallback(
    (w: Waiting | undefined) => {
      if (!w) return;
      clearTimeout(w.timer);
      show(waiting.current.filter((x) => x !== w));
      w.back();
    },
    [show],
  );
  const undo = useCallback(() => drop(waiting.current.at(-1)), [drop]);
  const lift = useCallback((pr: string) => drop(waiting.current.find((w) => w.pr === pr)), [drop]);
  const last = all.at(-1);
  return {
    /** What undo takes back now. Null when nothing waits. */
    label: last ? `${last.label}${all.length > 1 ? `, and ${all.length - 1} more` : ''}` : null,
    /** When that one was made. */
    at: last?.at ?? 0,
    /** How long it waits, in milliseconds. */
    ms: last?.ms ?? 0,
    /** Whether one is past its time to undo, but not with GitHub yet. */
    leaving: leaving > 0,
    /** The one that undo takes back now is a decision about a PR. */
    decides: !!last?.pr,
    /** When you decided about each PR that GitHub has not heard about yet. */
    down: Object.fromEntries(all.flatMap((w) => (w.pr ? [[w.pr, w.at] as const] : []))),
    queue,
    undo,
    /** Takes back what you decided about this PR, also when other changes came after it. */
    lift,
  };
}

/** `from` is the line you began at. With `grow` the comment that is there takes more lines. */
export type More = { text?: string; from?: number; grow?: boolean };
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

export function NoteCard({ id }: { id: string }) {
  const { notes, stop, tags, decide, edit, remove, codeOf } = useTalk();
  const n = notes.find((x) => x.id === id);
  const box = useRef<HTMLTextAreaElement>(null);
  const empty = useEffectEvent(() => !n?.text);
  useEffect(() => {
    if (empty()) box.current?.focus({ preventScroll: true });
  }, []);
  if (!n) return null;
  const code = suggests(n.text) ? null : codeOf(n);
  const suggest = () => {
    const { text, from, to } = withSuggestion(n.text, code!);
    edit(id, { text, ...(n.by ? { keep: true } : {}) });
    requestAnimationFrame(() => {
      box.current?.focus({ preventScroll: true });
      box.current?.setSelectionRange(from, to);
    });
  };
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
          {n.by ? 'Drafted · ' : ''}
          {n.path ? sayLines(n) : 'whole PR'}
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
            if (!n.text.trim() && (!n.by || n.asks)) remove(id);
          }}
        />
      </div>
      {n.why && (
        <p className="because">
          <Words>{n.why}</Words>
        </p>
      )}
      <div className="bot">
        {n.by ? (
          <>
            {!n.keep && (
              <button type="button" className="btn sm" onClick={() => decide(true, id)}>
                Tell the author <Key id="keep" />
              </button>
            )}
            {n.keep !== false && (
              <button type="button" className="btn sm" onClick={() => decide(false, id)}>
                Let it go <Key id="drop" />
              </button>
            )}
            <button type="button" className="btn sm bare" onClick={() => box.current?.focus()}>
              Edit <Key id="edit" />
            </button>
          </>
        ) : (
          <button type="button" className="btn sm bare" onClick={() => remove(id)}>
            Remove
          </button>
        )}
        {code !== null && (
          <button
            type="button"
            className="btn sm bare"
            title="Puts in the code of these lines, for you to change. The author can take it over with one press."
            // The box would lose the focus first, and an empty comment goes with it.
            onMouseDown={(e) => e.preventDefault()}
            onClick={suggest}
          >
            Suggest a change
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
