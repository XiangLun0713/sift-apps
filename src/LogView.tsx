import { type KeyboardEvent, type RefObject, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { api, type PrRef } from './api';
import { onceDrawn } from './app/useScroll';
import { num } from './bits';
import { type Block, type Check, firstError, type Log, readLog } from './checks';
import { Key } from './Key';
import { keyed, upTo } from './keyed';
import { type KeyId, pressed } from './keys';
import { Waits } from './Waits';

/** Kept until you quit, never on disk, because a log can hold anything. */
const known = new Map<number, { log: Log; cut: boolean }>();
const CHUNK = 200;

type Props = {
  pr: PrRef;
  check: Check;
  find: string;
  /** You asked for this log, so its keys work at once. */
  opened: boolean;
  lines: RefObject<HTMLElement | null>;
  onGo(pane: HTMLElement, line: Element, height: number): void;
  onSay(what: string): void;
};
/** The log of one check. It scrolls by itself, and while it has the cursor ← → Space and W work on it, not on the code. */
export function LogView({ pr, check, find, opened, lines, onGo, onSay }: Props) {
  const job = check.job!;
  const [, draw] = useState(0);
  const [error, setError] = useState('');
  const [whole, setWhole] = useState(false);
  const [unfolded, setUnfolded] = useState<Block[]>([]);
  /** The number of the line with the error you are at. */
  const [at, setAt] = useState<number | null>(null);
  const ask = useEffectEvent((j: number) => api.checkLog(pr, j));
  useEffect(() => {
    if (known.has(job)) return;
    let live = true;
    ask(job).then(
      (raw) => {
        known.set(job, { log: readLog(raw), cut: raw.cut });
        if (live) draw((n) => n + 1);
      },
      (e) => {
        if (live) setError(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [job]);
  const got = known.get(job);
  const short = !!got?.log.step && !whole;
  const blocks = useMemo(() => got?.log.blocks.filter((b) => !short || b.inStep) ?? [], [got, short]);
  const errors = useMemo(
    () => blocks.flatMap((b) => b.lines.filter((l) => l.kind === 'error').map((l) => l.n)),
    [blocks],
  );
  const go = (n: number, height = 0.2) => {
    setAt(n);
    onceDrawn(() => {
      const line = document.getElementById(`log${n}`);
      if (lines.current && line) onGo(lines.current, line, height);
    });
  };
  const toFirst = useEffectEvent(() => {
    const start = firstError(blocks);
    if (start) go(start.n, start.above ? 0.75 : 0.2);
  });
  useEffect(() => {
    if (got) toFirst();
  }, [got]);
  useEffect(() => {
    if (opened) lines.current?.focus({ preventScroll: true });
  }, [opened, lines]);
  const hop = (by: 1 | -1) => {
    if (!errors.length) return onSay('No line here is marked as an error');
    const i = errors.indexOf(at ?? -1);
    const next = i < 0 ? (by > 0 ? 0 : errors.length - 1) : i + by;
    if (errors.length === 1 && i === 0) onSay('That is the only one');
    else if (next === errors.length) onSay('That was the last one. Back to the first.');
    else if (next < 0) onSay('Back to the last one');
    go(errors[(next + errors.length) % errors.length]!);
  };
  const flip = () => {
    if (got?.log.step) setWhole((x) => !x);
  };
  const keys: Partial<Record<KeyId, (e: KeyboardEvent<HTMLElement>) => void>> = {
    nextPlace: () => hop(1),
    previousPlace: () => hop(-1),
    whole: flip,
    scroll: (e) => e.currentTarget.scrollBy({ top: (e.shiftKey ? -0.8 : 0.8) * e.currentTarget.clientHeight }),
  };
  const want = find.toLowerCase();
  const count = blocks.reduce((n, b) => n + b.lines.length, 0);
  return (
    <div className="logv">
      <div className="lh">
        <b>{check.name}</b>
        <span className="mid">{short ? got!.log.step : check.workflow}</span>
        {got && (
          <span className="dim">
            {num(count)} {count === 1 ? 'line' : 'lines'}
          </span>
        )}
        <span className="sp" />
        {got?.log.step && (
          <button type="button" className="btn sm" onClick={flip}>
            {whole ? 'Only the failed step' : 'Whole log'}
          </button>
        )}
        <span className="step">
          <button type="button" title="Previous error" aria-label="Previous error" onClick={() => hop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">
            {errors.indexOf(at ?? -1) + 1} of {errors.length}
          </span>
          <button type="button" title="Next error" aria-label="Next error" onClick={() => hop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
      </div>
      <section
        className="ls scroll"
        ref={lines}
        aria-label={`Log of ${check.name}`}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a part that scrolls must be reached without a mouse
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur();
          const id = pressed(e);
          const run = id && keys[id];
          if (!run || e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
          e.preventDefault();
          e.stopPropagation();
          run(e);
        }}
      >
        {error && <p className="mid">{error}</p>}
        {!got && !error && <Waits says="Getting the log" shape="code" rows={12} />}
        {got?.cut && !short && <p className="mid">This log is very long, so only its end is here.</p>}
        <div className="code log">
          {keyed(blocks, (b) => `${b.title} ${b.lines[0]?.n}`).map(([key, b]) => {
            const show =
              b.title === null ||
              unfolded.includes(b) ||
              (!!want && b.lines.some((l) => l.text.toLowerCase().includes(want)));
            return (
              <div key={key}>
                {b.title !== null && (
                  <button
                    type="button"
                    className="lg"
                    aria-expanded={show}
                    onClick={() => setUnfolded((o) => (o.includes(b) ? o.filter((x) => x !== b) : [...o, b]))}
                  >
                    <i>{show ? '▾' : '▸'}</i>
                    <span>{b.title}</span>
                  </button>
                )}
                {show &&
                  upTo(Math.ceil(b.lines.length / CHUNK)).map((c) => (
                    <div
                      key={c}
                      className="lc"
                      style={{ containIntrinsicSize: `auto ${Math.min(CHUNK, b.lines.length - c * CHUNK) * 1.6}em` }}
                    >
                      {b.lines.slice(c * CHUNK, (c + 1) * CHUNK).map((l) => (
                        <div
                          key={l.n}
                          id={l.kind === 'error' ? `log${l.n}` : undefined}
                          className={`ln ${l.kind}${l.n === at ? ' at' : ''}`}
                        >
                          <i>{l.n}</i>
                          <span>{l.text}</span>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
