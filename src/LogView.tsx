import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type PrRef } from './api';
import { num } from './bits';
import { type Block, type Check, firstError, type Log, readLog } from './checks';
import { Key } from './Key';

/** Kept until you quit, never on disk, because a log can hold anything. */
const known = new Map<number, { log: Log; cut: boolean }>();
const CHUNK = 200;

type Props = {
  pr: PrRef;
  check: Check;
  whole: boolean;
  find: string;
  position: string;
  onWhole(): void;
  onHop(by: 1 | -1): void;
  onReady(): void;
  onClose(): void;
  onGo(id: string, above: boolean): void;
};
export function LogView({ pr, check, whole, find, position, onWhole, onHop, onReady, onClose, onGo }: Props) {
  const job = check.job!;
  const [, draw] = useState(0);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState<Block[]>([]);
  useEffect(() => {
    if (known.has(job)) return;
    let live = true;
    api.checkLog(pr, job).then(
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
  const start = useMemo(() => firstError(blocks), [blocks]);
  const landed = useRef('');
  useEffect(() => {
    if (!got) return;
    onReady();
    if (landed.current === `${job}`) return;
    landed.current = `${job}`;
    if (start) onGo(`log${start.n}`, start.above);
  }, [got, short]);
  const want = find.toLowerCase();
  const count = blocks.reduce((n, b) => n + b.lines.length, 0);
  return (
    <>
      <div className="dh">
        <b>{check.name}</b>
        <span className="mid">{short ? got!.log.step : check.workflow}</span>
        {got && (
          <span className="dim">
            {num(count)} {count === 1 ? 'line' : 'lines'}
          </span>
        )}
        <span className="sp" />
        {got?.log.step && (
          <button type="button" className="btn sm" onClick={onWhole}>
            {whole ? 'Only the failed step' : 'Whole log'} <Key id="whole" />
          </button>
        )}
        <span className="step">
          <button type="button" title="Previous error" onClick={() => onHop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{position}</span>
          <button type="button" title="Next error" onClick={() => onHop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
        <button type="button" className="btn sm bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
      </div>
      {error && (
        <p className="mid" style={{ padding: 26 }}>
          {error}
        </p>
      )}
      {!got && !error && (
        <p className="mid" style={{ padding: 26 }}>
          Getting the log
        </p>
      )}
      {got?.cut && !short && (
        <p className="mid" style={{ padding: '14px 26px 0' }}>
          This log is very long, so only its end is here.
        </p>
      )}
      <div className="code log">
        {blocks.map((b, i) => {
          const show =
            b.title === null ||
            opened.includes(b) ||
            (!!want && b.lines.some((l) => l.text.toLowerCase().includes(want)));
          return (
            <div key={i}>
              {b.title !== null && (
                <button
                  type="button"
                  className="lg"
                  aria-expanded={show}
                  onClick={() => setOpened((o) => (o.includes(b) ? o.filter((x) => x !== b) : [...o, b]))}
                >
                  <i>{show ? '▾' : '▸'}</i>
                  <span>{b.title}</span>
                </button>
              )}
              {show &&
                Array.from({ length: Math.ceil(b.lines.length / CHUNK) }, (_, c) => (
                  <div
                    key={c}
                    className="lc"
                    style={{ containIntrinsicSize: `auto ${Math.min(CHUNK, b.lines.length - c * CHUNK) * 1.6}em` }}
                  >
                    {b.lines.slice(c * CHUNK, (c + 1) * CHUNK).map((l) => (
                      <div
                        key={l.n}
                        id={l.kind === 'error' ? `log${l.n}` : undefined}
                        data-stop={l.kind === 'error' || undefined}
                        className={`ln ${l.kind}`}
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
      {got && (
        <div className="end">
          <span>{short ? 'End of the failed step' : 'End of the log'}</span>
        </div>
      )}
    </>
  );
}
