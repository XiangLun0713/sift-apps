import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import { num } from './bits';

const LIMIT = 2000;
const paint = (name: string, ranges: Range[]) =>
  ranges.length ? CSS.highlights.set(name, new Highlight(...ranges)) : CSS.highlights.delete(name);

/** Every match on screen order. An unchanged line stands on both sides, so only its right side counts. */
function search(pane: HTMLElement, query: string): Range[] {
  const out: Range[] = [];
  const want = query.toLowerCase();
  if (!want) return out;
  for (const cell of pane.querySelectorAll('.l2 > span.d, .l2 > span:nth-child(4), .ln > span')) {
    const text = cell.textContent.toLowerCase();
    // A few letters change length in lower case, which would shift every later match.
    if (!text.includes(want) || text.length !== cell.textContent.length) continue;
    const nodes: [Text, number][] = [];
    const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(), at = 0; n; n = walk.nextNode()) {
      nodes.push([n as Text, at]);
      at += (n as Text).length;
    }
    for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + want.length)) {
      const r = document.createRange();
      const [a, from] = nodes.findLast(([, at]) => at <= i)!;
      const [b, to] = nodes.findLast(([, at]) => at < i + want.length)!;
      r.setStart(a, i - from);
      r.setEnd(b, i + want.length - to);
      out.push(r);
      if (out.length >= LIMIT) return out;
    }
  }
  return out;
}

type Props = {
  name: string;
  pane: RefObject<HTMLElement | null>;
  query: string;
  again: number;
  onQuery(q: string): void;
  onGo(row: Element): void;
  onWhole: (() => void) | null;
  onClose(): void;
  step: RefObject<(by: 1 | -1) => void>;
};
export function Find({ name, pane, query, again, onQuery, onGo, onWhole, onClose, step }: Props) {
  const [found, setFound] = useState<Range[]>([]);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLInputElement>(null);
  const now = useRef({ found, at });
  now.current = { found, at };
  const go = (list: Range[], i: number) => {
    setAt(i);
    now.current = { found: list, at: i };
    const r = list[i];
    paint('find-now', r ? [r] : []);
    const row = r?.startContainer.parentElement?.closest('.l2, .ln');
    if (row) onGo(row);
  };
  step.current = (by) => {
    const n = found.length;
    if (n) go(found, at < 0 ? (by > 0 ? 0 : n - 1) : (at + by + n) % n);
  };

  useEffect(() => {
    box.current?.focus();
    box.current?.select();
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- asking for the search again brings you back to its box
  }, [again]);
  // Typing goes to the first match from where you are reading.
  const start = useEffectEvent((e: HTMLElement, want: string) => {
    const list = search(e, want);
    setFound(list);
    paint('find', list);
    const top = e.getBoundingClientRect().top + 60;
    const here = list.findIndex((r) => r.getBoundingClientRect().bottom > top);
    go(list, list.length ? Math.max(0, here) : -1);
  });
  useEffect(() => {
    if (pane.current) start(pane.current, query);
  }, [query, pane]);
  // Folding, opening lines or another PR changes what there is to find, without moving you.
  useEffect(() => {
    const e = pane.current;
    if (!e) return;
    let frame = 0;
    const watch = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const old = now.current.found[now.current.at];
        const list = search(e, query);
        const i = old
          ? list.findIndex((r) => r.startContainer === old.startContainer && r.startOffset === old.startOffset)
          : -1;
        setFound(list);
        setAt(i);
        paint('find', list);
        paint('find-now', i < 0 ? [] : [list[i]!]);
      });
    });
    watch.observe(e, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [query, pane]);
  useEffect(
    () => () => {
      paint('find', []);
      paint('find-now', []);
    },
    [],
  );

  const many = found.length >= LIMIT;
  return (
    <search id="finder">
      <input
        ref={box}
        value={query}
        placeholder={name}
        aria-label={name}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.stopPropagation();
            step.current(e.shiftKey ? -1 : 1);
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <span className="mid">
        {!query
          ? ''
          : found.length
            ? `${at < 0 ? '' : `${num(at + 1)} of `}${num(found.length)}${many ? '+' : ''}`
            : 'No match'}
      </span>
      {query && onWhole && (
        <button type="button" className="btn sm" onClick={onWhole}>
          Search the whole diff
        </button>
      )}
      <button
        type="button"
        className="btn sm bare"
        title="Previous (⇧⏎)"
        aria-label="Previous match"
        disabled={!found.length}
        onClick={() => step.current(-1)}
      >
        ↑
      </button>
      <button
        type="button"
        className="btn sm bare"
        title="Next (⏎)"
        aria-label="Next match"
        disabled={!found.length}
        onClick={() => step.current(1)}
      >
        ↓
      </button>
      <button type="button" className="btn sm bare" title="Close (esc)" aria-label="Close" onClick={onClose}>
        ✕
      </button>
    </search>
  );
}
