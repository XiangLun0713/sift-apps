import { Fragment, useEffect, useRef } from 'react';
import type { Puzzle } from '../api';
import type { Sift } from '../app/useSift';
import { SettingPage } from '../pages/SettingPage';
import { Code } from '../reading-aids/CodeRow';
import { pageOf } from '../shell/slots';
import { supply } from './play';
import type { Playing } from './usePuzzle';

const codeOf = (text: string) => ({ type: ' ' as const, old: 0, new: 0, at: 0, text: text.replace(/\t/g, '    ') });
const Text = ({ text }: { text: string }) => {
  const line = codeOf(text);
  return (
    <span className="tx" style={{ '--in': `${line.text.search(/\S|$/)}ch` } as React.CSSProperties}>
      <Code line={line} plain={false} />
    </span>
  );
};

/** What it is, and how much there is of it. */
export function About({ sift, own }: { sift: Sift; own: Playing }) {
  const { found, error, load } = own;
  // Each time you come here, because a fetch in your checkout can bring new fixes.
  useEffect(load, [load]);
  return (
    <SettingPage sift={sift} name="Find the fault">
      {() => (
        <>
          <p className="mid">
            Code from your own repositories, as it was just before someone fixed it. Which line did the fix change? In
            some, nothing is wrong.
          </p>
          <p className="found">{error || (found ? supply(found) : 'Looking through old fixes')}</p>
          {found && !found.folder && (
            <button
              type="button"
              className="btn"
              onClick={() => sift.moves.openPage(pageOf('settings', 'claude'), 'Folder with your checkouts')}
            >
              Choose the folder
            </button>
          )}
          {!!found?.looked.length && (
            <dl className="supply">
              {found.looked.map((l) => (
                <div key={l.repo}>
                  <dt>{l.repo}</dt>
                  <dd>
                    {l.puzzles} from {l.fixes} fixes
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mid">
            Made on this Mac. Nothing is sent, nobody is named, and Sift keeps no score. It only remembers which ones
            you had.
          </p>
        </>
      )}
    </SettingPage>
  );
}

/** The code, one line to choose, and what came of it. */
export function Board({ own }: { own: Playing }) {
  const { puzzle, found } = own;
  if (puzzle) return <Lines key={puzzle.id} puzzle={puzzle} own={own} />;
  if (!found?.puzzles.length) return <p className="nocode">{found ? 'There is no puzzle to show.' : ''}</p>;
  return (
    <div className="puzzle">
      <p>You have had them all. New fixes bring new ones.</p>
      <div className="go">
        <button type="button" className="btn" onClick={own.again}>
          Start again
        </button>
      </div>
    </div>
  );
}

function Lines({ puzzle: p, own }: { puzzle: Puzzle; own: Playing }) {
  const { play, picked, setPicked } = own;
  const next = useRef<HTMLButtonElement>(null);
  // The lines can no longer be chosen, so the keyboard goes to what is left to do.
  useEffect(() => {
    if (play.over) next.current?.focus();
  }, [play.over]);
  const last = p.wrong.at(-1);
  return (
    <form
      className="puzzle"
      onSubmit={(e) => {
        e.preventDefault();
        if (picked) own.say(picked);
      }}
    >
      <h2>
        <b className="mono">{p.file}</b>
        <span className="mid">{p.repo}</span>
      </h2>
      <fieldset disabled={play.over} aria-label="Which line did the fix change?">
        {p.lines.map((text, i) => {
          const n = p.start + i;
          const gone = play.over && p.wrong.includes(n);
          return (
            <Fragment key={n}>
              <label className={gone ? 'd' : undefined}>
                <input
                  type="radio"
                  name="line"
                  aria-label={`Line ${n}: ${text.trim() || 'empty'}`}
                  checked={picked === n}
                  onChange={() => setPicked(n)}
                />
                <i>{n}</i>
                <Text text={text} />
              </label>
              {play.over &&
                n === last &&
                p.now.map((t, k) => (
                  // eslint-disable-next-line react/no-array-index-key -- the lines of a fix never move
                  <div key={k} className="a">
                    <i />
                    <Text text={t} />
                  </div>
                ))}
            </Fragment>
          );
        })}
      </fieldset>
      <output>{play.said || (picked ? `Line ${picked}` : 'Choose the line that was wrong.')}</output>
      <div className="go">
        {play.over ? (
          <button ref={next} type="button" className="btn main" onClick={own.next}>
            Next one
          </button>
        ) : (
          <>
            <button type="submit" className="btn main" disabled={!picked}>
              This line
            </button>
            <button type="button" className="btn" onClick={() => own.say('nothing')}>
              Nothing is wrong
            </button>
            <button type="button" className="btn bare" onClick={own.show}>
              Show me
            </button>
          </>
        )}
      </div>
    </form>
  );
}
