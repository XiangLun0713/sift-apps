import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import { num } from './bits';
import { CLOSED, isClosed, isUndrawn, standsFor, toPage, UNDRAWN, WHOLE } from './diff/held';
import type { Shown } from './diff/lines';

const LIMIT = 2000;
/** A match, by its line and its place among those on one side of it. Without a range, its line is not drawn yet. */
type Match = { at: string; range?: Range; undrawn?: { file: Element; line: Shown; place: Element } };
const paint = (name: string, matches: Match[]) => {
  const ranges = matches.flatMap((m) => m.range ?? []);
  if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
  else CSS.highlights.delete(name);
};

/** Where the words are. A few letters change length in lower case, which would shift every later match. */
function placesIn(words: string, want: string): number[] {
  const text = words.toLowerCase();
  const out: number[] = [];
  if (text.length !== words.length) return out;
  for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + want.length)) out.push(i);
  return out;
}
function rangesIn(cell: Element, want: string): Range[] {
  const places = placesIn(cell.textContent, want);
  if (!places.length) return [];
  const nodes: [Text, number][] = [];
  const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(), at = 0; n; n = walk.nextNode()) {
    nodes.push([n as Text, at]);
    at += (n as Text).length;
  }
  return places.map((i) => {
    const r = document.createRange();
    const [a, from] = nodes.findLast(([, at]) => at <= i)!;
    const [b, to] = nodes.findLast(([, at]) => at < i + want.length)!;
    r.setStart(a, i - from);
    r.setEnd(b, i + want.length - to);
    return r;
  });
}
/** The matches in one line on the page. An unchanged line stands on both sides, so only its right side counts. */
const inRow = (row: Element, name: string, want: string): Match[] =>
  [...row.querySelectorAll(':scope > span.d, :scope > span:nth-child(4), :scope.ln > span')].flatMap((cell) => {
    const side = cell.classList.contains('d') ? 'old' : 'new';
    return rangesIn(cell, want).map((range, i) => ({ at: `${name} ${side} ${i}`, range }));
  });
/** The same for a line that is not drawn. The indent is no text on the page, so it is none here. */
function inLine(undrawn: NonNullable<Match['undrawn']>, name: string, want: string): Match[] {
  const { line } = undrawn;
  if ('gap' in line.row) return [];
  const { left, right } = line.row;
  const on = (side: string, words: string | undefined) =>
    placesIn(words?.replace(/^[\t ]*/, '') ?? '', want).map((_, i) => ({
      at: `${name} ${side} ${i}`,
      undrawn,
    }));
  return [...on('old', left?.type === '-' ? left.text : ''), ...on('new', right?.text)];
}

const names = new WeakMap<Element, number>();
let last = 0;
/** The name of a line: its file, which is a new element for another PR or a push, and what that calls it. */
function nameOf(e: Element, key = ''): string {
  if (!names.has(e)) names.set(e, ++last);
  return `${names.get(e)} ${key}`;
}
/** Every match in the order on screen, also in lines that are not drawn. */
function search(pane: HTMLElement, query: string): Match[] {
  const out: Match[] = [];
  const want = query.toLowerCase();
  if (!want) return out;
  for (const e of pane.querySelectorAll<HTMLElement>(`.l2, .ln, .${UNDRAWN}, .${CLOSED}, .${WHOLE}`)) {
    const file = e.closest('.f');
    if (file && (isUndrawn(e) || isClosed(e) || e.classList.contains(WHOLE)))
      for (const s of standsFor(e)) out.push(...inLine({ file, line: s, place: e }, nameOf(file, s.key), want));
    else {
      const { row } = e.dataset;
      // A log has no files, and there each line has a name of its own.
      out.push(...inRow(e, file && row ? nameOf(file, row) : nameOf(e), want));
    }
    if (out.length >= LIMIT) return out.slice(0, LIMIT);
  }
  return out;
}
/** The row of a match, which is drawn first when it has to be. */
function rowOf(m: Match | undefined, query: string): { row?: Element | null; match?: Match } {
  if (!m?.undrawn) return { row: m?.range?.startContainer.parentElement?.closest('.l2, .ln'), match: m };
  const { file, line } = m.undrawn;
  const row = toPage(file, line);
  const name = nameOf(file, line.key);
  return { row, match: row ? inRow(row, name, query.toLowerCase()).find((x) => x.at === m.at) : undefined };
}
const bottomOf = (m: Match) => (m.range ?? m.undrawn!.place).getBoundingClientRect().bottom;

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
  const [found, setFound] = useState<Match[]>([]);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLInputElement>(null);
  const now = useRef({ found, at });
  now.current = { found, at };
  const go = (list: Match[], i: number) => {
    setAt(i);
    now.current = { found: list, at: i };
    const { row, match } = rowOf(list[i], query);
    paint('find-now', match ? [match] : []);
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
    now.current = { found: list, at: -1 };
    paint('find', list);
    const top = e.getBoundingClientRect().top + 60;
    const here = list.findIndex((m) => bottomOf(m) > top);
    // A line can only be drawn once React is done with this.
    queueMicrotask(() => {
      if (now.current.found === list) go(list, list.length ? Math.max(0, here) : -1);
    });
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
        const i = old ? list.findIndex((m) => m.at === old.at) : -1;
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
