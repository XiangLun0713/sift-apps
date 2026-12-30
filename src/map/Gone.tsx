import { useEffect, useRef } from 'react';
import type { CodeMap } from './useCodeMap';

/** The names that this PR only takes away. Each leads to the line that had it. */
export function Gone({ map }: { map: CodeMap }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const { gone, goGone, list } = map;
  const step = (e: React.KeyboardEvent<HTMLElement>) => {
    const by = e.key === 'ArrowDown' ? 'nextElementSibling' : e.key === 'ArrowUp' ? 'previousElementSibling' : null;
    if (e.key === 'Escape') list(false);
    else if (by && e.target instanceof HTMLElement) (e.target[by] as HTMLElement | null)?.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrows go through its buttons
    <section className="under gonelist" aria-label="Only taken away" onKeyDown={step}>
      <p className="dim">These names stand in the code that goes, and nowhere in what this diff leaves.</p>
      {gone.map(([name, at], i) => (
        <button type="button" key={name} ref={i ? undefined : first} onClick={() => goGone(at)}>
          <b>{name}</b>
          <code>{at.text}</code>
          <span className="dim">
            {at.path.slice(at.path.lastIndexOf('/') + 1)}, line {at.n}
          </span>
        </button>
      ))}
    </section>
  );
}
