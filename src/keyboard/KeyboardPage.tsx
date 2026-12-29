import { useEffect, useRef } from 'react';
import { Grain } from '../bits';
import { keyLabel, KEYS, PLAIN, written } from '../keys';
import { setLitOn, useLitOn } from '../lit/useLit';
import type { Risk } from '../risk';
import { Pick, Row, Switch } from '../settingParts';
import { useSetting } from '../settings';
import { holdFor } from '../shell/hold';
import { UNDO_SETTING, UNDO_TIMES, type UndoTime } from '../shell/undo';
import { ACTIONS, holderOf, nameOf, plain, presetOf, PRESETS } from './keymap';
import type { Keyboard } from './useKeyboard';
import './keyboard.css';

const ROWS = ['1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./?'];
const RISKS: [Risk, string][] = [
  ['low', 'Low risk'],
  ['medium', 'Medium risk'],
  ['high', 'High risk'],
];

/** Every action and its key. */
export function KeyActions({
  keys: { map, letters, setLetters, picked, pick, start },
  onAll,
}: {
  keys: Keyboard;
  onAll(): void;
}) {
  const from = presetOf(map);
  const lights = useLitOn();
  const [undo, setUndo] = useSetting<UndoTime>(...UNDO_SETTING);
  return (
    <>
      <h1>Keyboard</h1>
      <p className="mid">
        Pick an action, then press its new key. If the key is taken, the two swap. Arrows and keys with ⌘ always work.
      </p>
      <p className="go1">
        <button type="button" className="btn sm" onClick={onAll}>
          Show all keys
        </button>
      </p>
      <Row
        name="Single letter keys"
        note={`Off, a letter on its own does nothing, so a slip or a spoken word sets nothing off. Everything still has a button or is in ${keyLabel('search')}`}
      >
        <Switch name="Single letter keys" on={letters} onChange={setLetters} />
      </Row>
      <Row
        name="Light the key that helps"
        note="When you stop for a moment. It never lights one that decides, and goes once you know the key"
      >
        <Switch name="Light the key that helps" on={lights} onChange={setLitOn} />
      </Row>
      <Row
        name="Time to undo"
        note="How long Sift waits before GitHub hears of what you did. Quit before that and it is not sent"
      >
        <Pick value={undo} names={UNDO_TIMES} onPick={(t) => setUndo(t)} />
      </Row>
      <h2 id="from">Start from</h2>
      <fieldset className="seg" aria-labelledby="from">
        {Object.keys(PRESETS).map((name) => (
          <button type="button" key={name} aria-pressed={from === name} onClick={() => start(name)}>
            {name}
          </button>
        ))}
      </fieldset>
      {ACTIONS.map(({ title, all }) => (
        <section key={title}>
          <h2>{title}</h2>
          <div className="keyacts">
            {all.map(({ id, name }) => (
              <button type="button" key={id} aria-pressed={picked === id} onClick={() => pick(id)}>
                <span>{name}</span>
                <span>
                  {!PLAIN[id] && <kbd>{KEYS[id].label}</kbd>}
                  {map[id] && <kbd>{written(map[id])}</kbd>}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/** The next key pressed goes to the picked action, and nowhere else. */
function useNextKey({ picked, pick, set }: Keyboard, busy: boolean) {
  const latest = useRef(set);
  latest.current = set;
  useEffect(() => {
    if (!picked || busy) return;
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = plain(e.key);
      if (!key && e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (key) latest.current(picked, key);
      else pick(null);
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, [picked, busy, pick]);
  // Leaving the page is not an answer.
  useEffect(() => () => pick(null), [pick]);
}

/** The drawn keyboard. `busy` is while a sheet is on top, which gets the keys then. */
export function KeyBoard({ keys, busy }: { keys: Keyboard; busy: boolean }) {
  const { map, picked, pick, set, said, undo } = keys;
  useNextKey(keys, busy);
  // A keyboard from another country has keys that are not drawn.
  const others = Object.values(map).filter((k) => !ROWS.join('').includes(k));
  return (
    <div className="keypage">
      <h2>{picked ? `Press the new key for “${nameOf(picked)}”` : 'Your keys'}</h2>
      <div className="board">
        {[...ROWS, others.join('')].filter(Boolean).map((row, i) => (
          <div key={row} style={{ '--in': i % ROWS.length } as React.CSSProperties}>
            {[...row].map((k) => {
              const id = holderOf(map, k);
              return (
                <button
                  type="button"
                  key={k}
                  className={id ? 'has' : ''}
                  title={id ? nameOf(id) : 'Free'}
                  aria-label={`${written(k)}, ${id ? nameOf(id) : 'free'}`}
                  aria-pressed={!!picked && id === picked}
                  onClick={() => (picked ? set(picked, k) : id && pick(id))}
                >
                  {written(k)}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="keysaid">
        <output className="mid">
          {picked ? 'Or click it above. esc leaves it as it is.' : said || 'Click a key to change what it does.'}
        </output>
        {picked
          ? !PLAIN[picked] &&
            map[picked] && (
              <button type="button" className="btn sm" onClick={() => set(picked, undefined)}>
                Use only {KEYS[picked].label}
              </button>
            )
          : undo && (
              <button type="button" className="btn sm" onClick={undo}>
                Put the old keys back
              </button>
            )}
      </div>
      <h2>Approving takes longer when it matters more</h2>
      <ul className="holdtimes">
        {RISKS.map(([risk, name]) => (
          <li key={risk}>
            <Grain risk={risk} />
            <b>{name}</b>
            <span className="mid">{holdFor(risk) ? `Hold for ${holdFor(risk) / 1000} s` : 'One tap'}</span>
          </li>
        ))}
      </ul>
      <p className="mid">
        This goes for whichever key approves. A click on the button asks once more instead. A key that stays down never
        approves a second pull request.
      </p>
    </div>
  );
}
