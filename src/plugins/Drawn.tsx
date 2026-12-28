import { Fragment } from 'react';
import type { At, Part, Said } from '../api';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import type { Pr } from '../model';
import { unseen } from './asked';
import { goTo } from './goTo';
import { useSaid } from './live';
import './plugins.css';

const More = ({ n }: { n: number }) => (n ? <p className="mid">And {num(n)} more</p> : null);

/** Sift draws, so a plugin can neither look like a part of Sift nor put anything in the page itself. */
function Drawing({ part }: { part: Part }) {
  if ('big' in part)
    return (
      <p className="big">
        <b>{part.big}</b> <span className="mid">{part.label}</span>
      </p>
    );
  if ('list' in part)
    return (
      <>
        <ul className="lines">
          {part.list.map((text, i) => (
            // eslint-disable-next-line react/no-array-index-key -- two rows can hold the same words, and none has state
            <li key={`${i} ${text}`}>{text}</li>
          ))}
        </ul>
        <More n={part.more} />
      </>
    );
  if ('bars' in part) {
    const most = Math.max(...part.bars.map(([, n]) => n), 0) || 1;
    return (
      <>
        <ul className="pbars">
          {part.bars.map(([name, n], i) => (
            // eslint-disable-next-line react/no-array-index-key -- two rows can hold the same words, and none has state
            <li key={`${i} ${name}`}>
              <span title={name}>{name}</span>
              <i style={{ width: `${(Math.max(n, 0) / most) * 100}%` }} />
              <b>{num(n)}</b>
            </li>
          ))}
        </ul>
        <More n={part.more} />
      </>
    );
  }
  return <p>{part.text}</p>;
}

type Go = (at: At) => void;
type Props = { said: Said | null; parts: Part[]; pr: Pr; onGo?: Go };
/** Some of what a plugin says about this PR, or why it says nothing. Without `onGo` a place is only named. */
export function Parts({ said, parts, pr, onGo }: Props) {
  const missing = unseen(pr);
  return (
    <div className="drawn">
      {!said ? (
        <p className="mid">{pr.files ? 'Running' : 'Waiting for the files of this PR'}</p>
      ) : 'problem' in said ? (
        <p className="wrong">{said.problem}</p>
      ) : parts.length ? (
        parts.map((p, i) => (
          // eslint-disable-next-line react/no-array-index-key -- parts have no name, and none of them has state
          <Fragment key={i}>
            <Drawing part={p} />
            {p.at && <Where at={p.at} onGo={onGo} />}
          </Fragment>
        ))
      ) : (
        <p className="mid">It has nothing to say about this PR.</p>
      )}
      {said && missing > 0 && (
        <p className="mid">
          GitHub gave no lines for {missing === 1 ? '1 file' : `${missing} files`}, so the plugin did not see them.
        </p>
      )}
    </div>
  );
}

/** Where a part leads. The place is written out, so its words cannot promise another one. */
function Where({ at, onGo }: { at: At; onGo?: Go }) {
  const words = `${at.path}:${at.line}`;
  if (!onGo) return <p className="where">{words}</p>;
  return (
    <button type="button" className="where" onClick={() => onGo(at)}>
      {words}
    </button>
  );
}

/** What a plugin says in its own panel. */
export function Drawn({ sift, code, pr }: { sift: Sift; code: string; pr: Pr }) {
  const said = useSaid(code, pr, true);
  return <Parts said={said} parts={said && 'adds' in said ? said.adds.panel : []} pr={pr} onGo={goTo(sift, pr)} />;
}
