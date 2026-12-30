import { useEffectEvent, useLayoutEffect, useReducer } from 'react';
import { type KeyId, ownKey, pressed } from '../../keys';
import { begin, type Plain, press, type State } from './act';
import { Risked, SIGNS, Told } from './parts';

/** Those that are acted out, also as buttons. */
const KEYS: [KeyId, string][] = [
  ['previousPr', 'Previous'],
  ['nextPr', 'Next'],
  ['nextPlace', 'Read on'],
  ['approve', 'Approve'],
  ['comment', 'Comment'],
  ['snooze', 'Snooze'],
  ['focus', 'Focus'],
  ['guard', 'Guard'],
  ['undo', 'Undo'],
];

type Props = {
  prs: Plain[];
  at: number;
  /** The key is still down, and letting go ends it. */
  held: boolean;
  onClose(): void;
};
/** What is on your screen, drawn once more, where any key says and shows what it does and does nothing. */
export function Pretend({ prs, at, held, onClose }: Props) {
  const [s, act] = useReducer((old: State, id: KeyId) => press(old, id, prs), begin(at));
  const pr = prs[s.at]!;
  const down = useEffectEvent((e: KeyboardEvent) => {
    // With these a key belongs to macOS, or to who reads the screen aloud.
    if (e.ctrlKey || e.altKey || e.key === 'Tab') return;
    // While ? is down so is ⇧, and then A still means A.
    const id = (held && !e.metaKey && pressed({ key: e.key, metaKey: false, shiftKey: false })) || pressed(e);
    if (!id) return;
    // On a button reached with Tab, these two press it.
    if ((id === 'go' || id === 'scroll') && e.target instanceof Element && e.target.closest('button')) return;
    // The window behind must not hear any of it.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat || (held && id === 'help')) return;
    if (id === 'close' || id === 'help') onClose();
    else act(id);
  });
  // Before it shows, so that no key falls between this and what stood here while it loaded.
  useLayoutEffect(() => {
    const first = (e: KeyboardEvent) => down(e);
    addEventListener('keydown', first, true);
    return () => removeEventListener('keydown', first, true);
  }, []);
  return (
    <div className="pretend any">
      <header>
        <p aria-live="polite">
          {s.key && ownKey(s.key) && <kbd className="big">{ownKey(s.key)}</kbd>}
          <span>
            <Told names={KEYS}>{s.says}</Told>
          </span>
        </p>
        {held ? (
          <span className="letgo">Let go to stop</span>
        ) : (
          <button type="button" className="btn" onClick={onClose}>
            Stop
          </button>
        )}
      </header>
      {!s.only && (
        <nav aria-label="Your list, only drawn">
          <ul>
            {prs.map(({ title, risk }, i) => (
              // eslint-disable-next-line react/no-array-index-key -- the drawing never changes its order, and two can have one title
              <li key={i} data-at={i === s.at || undefined} data-gone={s.gone[i]}>
                {risk && <Risked risk={risk} />}
                <span>{title}</span>
                {s.gone[i] && <small>{s.gone[i]}</small>}
              </li>
            ))}
          </ul>
        </nav>
      )}
      <section aria-label={pr.title}>
        <h4>
          {pr.risk && <Risked risk={pr.risk} />} {pr.title} <small>by {pr.author}</small>
        </h4>
        <div className="lines">
          {pr.code.map(([kind, text], i) => (
            // eslint-disable-next-line react/no-array-index-key -- lines of code can be the same, and never move here
            <p key={i} data-kind={kind || undefined} data-at={i === s.line || undefined} aria-label={SIGNS[kind]}>
              <i>{kind}</i>
              {text}
              {i === s.line && s.beside && <b>{s.beside === 'guard' ? 'Guarded' : 'Your comment'}</b>}
            </p>
          ))}
          {!pr.code.length && <p>The code is not here yet.</p>}
        </div>
      </section>
      <footer>
        {KEYS.map(([id, name]) => (
          <button type="button" key={id} className="btn" onClick={() => act(id)}>
            <span className="what">{name}</span> {ownKey(id) && <kbd>{ownKey(id)}</kbd>}
          </button>
        ))}
      </footer>
    </div>
  );
}
