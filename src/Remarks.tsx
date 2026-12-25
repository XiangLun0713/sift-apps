import { useEffect, useRef, useState } from 'react';
import type { Remark } from './api';
import { age } from './bits';
import { Clamp } from './Clamp';
import { Faces } from './Faces';
import { Key } from './Key';
import type { Image } from './mention';
import { Write } from './Write';

const DID: Record<string, string> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'asked for changes',
  COMMENTED: 'reviewed',
  DISMISSED: 'reviewed, dismissed',
};
const SHOWN = 4;

// GitHub has already cleaned this HTML, and the page's policy blocks scripts from anywhere else.
const Body = ({ html }: { html: string }) => <div className="body" dangerouslySetInnerHTML={{ __html: html }} />;
/** The comment that a link points at. `onLinked` is called once it has been shown. */
type Linked = { linked: string | null; onLinked(): void };
/** Only comments you did not ask to see are cut to a few lines. */
const One = ({
  r,
  whole = false,
  linked,
  onLinked,
  onReply,
}: Linked & {
  r: Remark;
  whole?: boolean;
  onReply: ((who: string) => void) | null;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const here = linked === r.id;
  useEffect(() => {
    if (!here) return;
    box.current?.scrollIntoView({ block: 'center' });
    box.current?.classList.add('at');
    onLinked();
  }, [here, onLinked]);
  return (
    <div className="rem" ref={box}>
      <p className="by">
        <b>{r.who}</b>
        <span className="dim">
          {r.review ? `${DID[r.review] ?? 'reviewed'} · ` : ''}
          {age(r.at)}
          {age(r.at) === 'today' ? '' : ' ago'}
        </span>
        <span className="sp" />
        {onReply && (
          <button type="button" className="btn sm bare" onClick={() => onReply(r.who)}>
            Reply
          </button>
        )}
      </p>
      {whole ? (
        <Body html={r.html} />
      ) : (
        <Clamp>
          <Body html={r.html} />
        </Clamp>
      )}
      <Faces id={r.id} reactions={r.reactions} />
    </div>
  );
};

/** What you are writing about the PR as a whole. Null when the box is closed. */
export type Saying = { text: string; again: number; images: Image[] } | null;
type Props = Linked & {
  /** Not known until GitHub has answered. */ all: Remark[] | undefined;
  sent: string[];
  saying: Saying;
  canSay: boolean;
  onType(text: string): void;
  onImage(image: Image): void;
  onOpen(who?: string): void;
  onSend(): void;
  onCancel(): void;
};
/** Comments on the PR as a whole. Those by people only. */
export function Remarks({
  all,
  linked,
  onLinked,
  sent,
  saying,
  canSay,
  onType,
  onImage,
  onOpen,
  onSend,
  onCancel,
}: Props) {
  const [more, setMore] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const again = saying?.again;
  useEffect(() => {
    if (again === undefined) return;
    const t = box.current;
    t?.focus({ preventScroll: true });
    t?.setSelectionRange(t.value.length, t.value.length);
    t?.scrollIntoView({ block: 'nearest' });
  }, [again]);
  const people = all?.filter((r) => !r.bot && !r.hidden) ?? [];
  const shown = more ? people : people.slice(-SHOWN);
  const older = !!linked && people.slice(0, -SHOWN).some((r) => r.id === linked);
  useEffect(() => {
    if (older) setMore(true);
  }, [older]);
  if (all && !people.length && !sent.length && !canSay) return null;
  return (
    <div id="remarks">
      <h2>
        Comments<span>{all ? people.length || 'None' : 'Loading'}</span>
      </h2>
      {shown.length < people.length && (
        <button type="button" className="btn sm bare" onClick={() => setMore(true)}>
          Show {people.length - shown.length} earlier
        </button>
      )}
      {shown.map((r) => (
        <One key={r.id} r={r} linked={linked} onLinked={onLinked} onReply={canSay ? onOpen : null} />
      ))}
      {sent.map((t, i) => (
        <div key={i} className="rem">
          <p className="by">
            <b>You</b>
            <span className="dim">just now</span>
          </p>
          <p className="mid plain">{t}</p>
        </div>
      ))}
      {saying ? (
        <div className="rep">
          <Write
            box={box}
            value={saying.text}
            placeholder="Comment on the whole PR"
            aria-label="Comment on the whole PR"
            onText={onType}
            images={saying.images}
            onImage={onImage}
          />
          <div>
            <button type="button" className="btn sm main" disabled={!saying.text.trim()} onClick={onSend}>
              Comment <Key id="confirm" />
            </button>
            <button type="button" className="btn sm bare" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        canSay && (
          <button type="button" className="rf wide" onClick={() => onOpen()}>
            Add a comment
          </button>
        )
      )}
    </div>
  );
}

/** Comments by bots, and those somebody has hidden. One PR can have dozens. */
export function BotRemarks({ all, linked, onLinked }: Linked & { all: Remark[] | undefined }) {
  const [open, setOpen] = useState(false);
  const rest = all?.filter((r) => r.bot || r.hidden) ?? [];
  const here = rest.some((r) => r.id === linked);
  useEffect(() => {
    if (here) setOpen(true);
  }, [here]);
  if (!rest.length)
    return (
      <details className="still" open={false}>
        <summary onClick={(e) => e.preventDefault()}>
          Comments by bots<span>{all ? 'None' : 'Loading'}</span>
        </summary>
      </details>
    );
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Comments by bots{rest.some((r) => !r.bot) ? ', or hidden' : ''}
        <span>{rest.length}</span>
      </summary>
      {open && rest.map((r) => <One key={r.id} r={r} whole linked={linked} onLinked={onLinked} onReply={null} />)}
    </details>
  );
}
