import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Chevron } from './bits';

const WIDTH = 400;
type Props = {
  name: string;
  tone: string;
  value: ReactNode;
  says: string;
  below?: ReactNode;
  className?: string;
  /** There is nothing more behind it, so there is nothing to press. */
  still?: boolean;
  children(hide: () => void): ReactNode;
};
/** A fact at the top of a PR. Pointing at it, or pressing it, shows what is behind it. */
export function PopFact({ name, tone, value, says, below, className = '', still, children }: Props) {
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = () => {
    clearTimeout(timer.current);
    const r = box.current?.getBoundingClientRect();
    if (r) setPlace({ left: Math.max(8, Math.min(r.left - 14, innerWidth - WIDTH - 8)), top: r.bottom + 6 });
  };
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setPlace(null);
  }, []);
  // The delays let the pointer pass over without opening it, and cross the gap without closing it.
  const soon = (then: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(then, ms);
  };
  const open = !!place;
  useEffect(() => () => clearTimeout(timer.current), []);
  // With useEffect it would listen a moment after it is on screen, and an esc in between would not close it.
  useLayoutEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        hide();
      }
    };
    const pane = box.current?.closest('.scroll');
    addEventListener('keydown', esc, true);
    addEventListener('resize', hide);
    pane?.addEventListener('scroll', hide);
    return () => {
      removeEventListener('keydown', esc, true);
      removeEventListener('resize', hide);
      pane?.removeEventListener('scroll', hide);
    };
  }, [open, hide]);
  if (still)
    return (
      <div className={`pf ${tone}`} data-fact={name}>
        <dt>{name}</dt>
        <dd className="c">{value}</dd>
        {below && <dd>{below}</dd>}
      </div>
    );
  return (
    <div
      ref={box}
      className={`pf ${tone}`}
      data-fact={name}
      onPointerEnter={() => soon(show, open ? 0 : 120)}
      onPointerLeave={() => soon(hide, 200)}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) hide();
      }}
    >
      <dt>
        {name}
        <Chevron />
      </dt>
      <dd className="c">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${name}: ${says}`}
          onClick={(e) => (open && !e.detail ? hide() : show())}
        >
          {value}
        </button>
      </dd>
      {below && <dd>{below}</dd>}
      {place && (
        // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- these are facts, and a fieldset is for a form
        <dd className={`pop ${className}`} role="group" aria-label={name} style={{ ...place, width: WIDTH }}>
          {children(hide)}
        </dd>
      )}
    </div>
  );
}
