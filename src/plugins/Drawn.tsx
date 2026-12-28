import { useEffect, useState } from 'react';
import type { Part, Said } from '../api';
import { num } from '../bits';
import type { Pr } from '../model';
import { unseen } from './asked';
import type { Runs } from './useRuns';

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

/** `writing` is for code that is not in a file yet, whose answers are not kept. */
type Props = { runs: Runs; code: string; pr: Pr; writing?: boolean };
/** What a plugin says about this PR. The last answer stays until the next one is there. */
export function Drawn({ runs: { run, known }, code, pr, writing = false }: Props) {
  const [last, setLast] = useState<Said | null>(null);
  // An answer from before you came here is drawn at once.
  const said = known(code, pr) ?? last;
  const missing = unseen(pr);
  useEffect(() => {
    if (!pr.files) return;
    let live = true;
    void run(code, pr, !writing).then((r) => {
      if (live) setLast(r);
    });
    return () => {
      live = false;
    };
  }, [run, code, pr, writing]);
  return (
    <div className="drawn">
      {!said ? (
        <p className="mid">{pr.files ? 'Running' : 'Waiting for the files of this PR'}</p>
      ) : 'problem' in said ? (
        <p className="wrong">{said.problem}</p>
      ) : said.parts.length ? (
        // eslint-disable-next-line react/no-array-index-key -- parts have no name, and none of them has state
        said.parts.map((p, i) => <Drawing key={i} part={p} />)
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
