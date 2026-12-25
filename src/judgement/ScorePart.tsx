import type { Score } from '../api';
import { called } from '../model';
import { verdictOn } from './guess';
import './guess.css';

const reviews = (n: number) => `${n} ${n === 1 ? 'review' : 'reviews'}`;
const DID = { approve: 'approve', comment: 'comment' };

/** How often Sift guessed right, beside what guessing "approve" every time would have done. */
export function ScorePart({ score }: { score: Score | undefined }) {
  if (!score) return null;
  const { last, right, always } = score;
  return (
    <>
      <p className="mid">
        Before you open a PR, Sift guesses whether you will approve it or comment. The guess opens once your review is
        sent. It is made on this Mac, from the PR and your earlier reviews, and Claude is not asked.
      </p>
      {last.length > 0 && (
        <>
          <p className="score">
            <b>
              {right} of {last.length}
            </b>{' '}
            guessed right
          </p>
          <div className="dots2" aria-hidden="true">
            {last.toReversed().map((o, i) => (
              // eslint-disable-next-line react/no-array-index-key -- a PR can be in it more than once, and the order never changes
              <i key={i} className={o.guessed === o.decided ? '' : 'wrong'} />
            ))}
          </div>
          <p>
            Always guessing “approve” would have been right for {always} of {last.length}.
          </p>
        </>
      )}
      <p className="mid">{verdictOn(score)}</p>
    </>
  );
}

/** The latest reviews and what Sift had guessed. */
export function LatestGuesses({ score }: { score: Score | undefined }) {
  const last = score?.last.slice(0, 20) ?? [];
  return (
    <>
      <h2>Your last {last.length > 1 ? reviews(last.length) : 'review'}</h2>
      {last.length ? (
        <table className="guesses">
          <thead>
            <tr>
              <th>PR</th>
              <th>Sift guessed</th>
              <th>You chose</th>
            </tr>
          </thead>
          <tbody>
            {last.map((o, i) => (
              // eslint-disable-next-line react/no-array-index-key -- a PR can be in it more than once
              <tr key={i} className={o.guessed === o.decided ? '' : 'wrong'}>
                <td>{called(o.pr)}</td>
                <td>{DID[o.guessed]}</td>
                <td>{DID[o.decided]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mid">None yet. Send a review from Sift and its guess shows here.</p>
      )}
    </>
  );
}
