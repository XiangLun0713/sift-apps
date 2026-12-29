import { type MouseEvent, useEffect, useEffectEvent, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Key } from '../../Key';
import { type KeyId, pressed } from '../../keys';
import { holdFor } from '../../shell/hold';
import { Risked, SIGNS, Told } from './parts';
import { type Act, helps, isOut, isOver, start, type State, step } from './play';
import { PRS } from './prs';
import { Shop } from './Shop';
import { useHeld } from './useHeld';

const KEYS: [KeyId, string][] = [
  ['previousPlace', 'Back'],
  ['nextPlace', 'Read on'],
  ['previousPr', 'Previous'],
  ['nextPr', 'Next'],
  ['approve', 'Approve'],
  ['undo', 'Undo'],
  ['comment', 'Comment'],
];
const MOVES: Partial<Record<KeyId, Act>> = {
  previousPlace: { to: 'line', by: -1 },
  nextPlace: { to: 'line', by: 1 },
  previousPr: { to: 'pr', by: -1 },
  nextPr: { to: 'pr', by: 1 },
  undo: 'undo',
  comment: 'comment',
};
/** How long you can look for yourself before a key lights, by PR. The last one is yours to find. */
const LIGHTS = [600, 1_500, 3_000, 10_000];

/** The key that helps, once you have not moved for a while. */
function useLight(s: State) {
  const [lit, setLit] = useState<KeyId | null>(null);
  useEffect(() => {
    setLit(null);
    const t = setTimeout(() => setLit(helps(s, PRS)), LIGHTS[s.at]);
    return () => clearTimeout(t);
  }, [s]);
  return lit;
}

/** Four made-up pull requests with the keys of Sift, beside a shop that shows what each one does. It knows nothing of the real ones. */
export function Board({ wait, onClose }: { wait: number; onClose(): void }) {
  const [s, act] = useReducer((old: State, a: Act) => step(old, a, PRS), start(PRS, wait));
  /** A press of the mouse that has to be held. */
  const mouse = useRef<'none' | 'down' | 'held'>('none');
  /** The PR you were asked about, by a press that was not held. */
  const [asked, setAsked] = useState(-1);
  const lit = useLight(s);
  const pr = PRS[s.at]!;
  const over = isOver(s, PRS);
  const decided = !!s.done[s.at] || s.live !== null;
  const ms = decided ? 0 : holdFor(pr.risk);
  const { on, start: hold } = useHeld(
    ms,
    () => {
      if (mouse.current === 'down') mouse.current = 'held';
      act('approve');
    },
    // The mouse gets its click after this, and that one asks.
    (by) => by && act('early'),
  );
  useEffect(() => {
    if (s.live === null) return;
    const t = setTimeout(() => act('sent'), wait);
    return () => clearTimeout(t);
  }, [s.live, wait]);
  const down = useEffectEvent((e: KeyboardEvent) => {
    // With these a key belongs to macOS, or to who reads the screen aloud.
    if (e.ctrlKey || e.altKey) return;
    const id = pressed(e);
    const move = id && MOVES[id];
    if (!move && id !== 'approve' && id !== 'close') return;
    // The window behind must not hear any of it.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (id === 'close') return onClose();
    if (e.repeat && typeof move !== 'object') return;
    setAsked(-1);
    if (move) act(move);
    else hold(e.code);
  });
  // Before it shows, so that no key falls between this and what stood here while it loaded.
  useLayoutEffect(() => {
    const first = (e: KeyboardEvent) => down(e);
    addEventListener('keydown', first, true);
    return () => removeEventListener('keydown', first, true);
  }, []);
  const clicked = (e: MouseEvent) => {
    const held = mouse.current === 'held';
    mouse.current = 'none';
    // Letting go after a hold is a click too.
    if (held && e.detail) return;
    if (ms && asked !== s.at) return setAsked(s.at);
    setAsked(-1);
    act('approve');
  };
  return (
    <div className="pretend">
      <header>
        <p aria-live="polite">
          <Told names={KEYS}>
            {asked === s.at ? `Approve this ${pr.risk}-risk PR? Press the button once more.` : s.says}
          </Told>
        </p>
        <button type="button" className={`btn${over ? ' main' : ''}`} onClick={onClose}>
          {over ? 'Done' : 'Skip'}
        </button>
      </header>
      <nav aria-label="Made-up pull requests">
        {PRS.map(({ title, risk }, i) => (
          <button type="button" key={title} aria-current={i === s.at} onClick={() => act({ pr: i })}>
            <Risked risk={risk} />
            <span>{title}</span>
            {s.done[i] && <small>{s.done[i]}</small>}
          </button>
        ))}
      </nav>
      <section aria-label={pr.title}>
        {on && <i className="held" style={{ animationDuration: `${ms}ms` }} />}
        <h4>
          <Risked risk={pr.risk} /> {pr.title}{' '}
          <small>
            by {pr.author}, {s.at + 1} of {PRS.length}
          </small>
        </h4>
        <div className="lines">
          {pr.code.map(([kind, text], i) => {
            const mended = s.done[s.at] === 'asked' && pr.fault?.line === i;
            return (
              <button
                type="button"
                key={text}
                data-kind={kind || undefined}
                aria-current={i === s.line}
                aria-label={`${mended ? 'Mended' : SIGNS[kind]}: ${mended ? pr.fault!.mended : text}`}
                onClick={() => act({ line: i })}
              >
                <i>{kind}</i>
                {mended ? pr.fault!.mended : text}
              </button>
            );
          })}
        </div>
        <div className="talked" aria-live="polite">
          {s.talk.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </section>
      <figure>
        <figcaption>The shop, as people see it</figcaption>
        <Shop key={pr.title} pr={pr} out={isOut(s, s.at)} />
        {s.live !== null && <i className="fuse" style={{ animationDuration: `${wait}ms` }} />}
      </figure>
      <footer>
        {KEYS.map(([id, name]) => (
          <button
            type="button"
            key={id}
            className="btn"
            data-lit={lit === id || undefined}
            onPointerDown={(e) => {
              if (id !== 'approve' || e.button || !ms) return;
              mouse.current = 'down';
              hold('');
            }}
            onClick={(e) => (id === 'approve' ? clicked(e) : act(MOVES[id]!))}
          >
            <span className="what">{name}</span> <Key id={id} />
          </button>
        ))}
      </footer>
    </div>
  );
}
