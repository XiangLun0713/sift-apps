import type { ReactNode } from 'react';
import { api, refOf } from '../api';
import type { Sift } from '../app/useSift';
import { ShowsLess } from '../calm/ShowsLess';
import { called } from '../model';
import { didWords, restWords, today, withYou } from './ending';
import './ending.css';

/** As many of your own PRs as fit in a glance. */
const MOST = 3;

/**
 * Takes the place of Home once nothing waits for your review and you have sent one. It says what you said, because now
 * you can still take a second look, and then it lets you go.
 */
export function TheEnd({ sift, children }: { sift: Sift; children: ReactNode }) {
  const { queue, rows, home, ending, moves, notices } = sift;
  const { fitted } = rows;
  const said = today(ending.said, queue.now);
  const fits = !!fitted && fitted.set.every((k) => queue.doneNow[k]);
  if (!said.length || (home.first && !fits)) return children;
  const own = withYou(queue.mine, queue.doneNow);
  return (
    <section className="home end" aria-label="The end">
      <h1>{home.first ? `Those were your ${fitted!.time} minutes` : 'That was the last one'}</h1>
      <p className="mid">
        {home.first ? restWords(home.first.pr.title, queue.count) : 'Nothing waits for your review.'}
      </p>
      <div className="row2">
        <button type="button" className="btn main" onClick={() => void api.closeWindow().catch(notices.say)}>
          Close Sift <kbd>⌘W</kbd>
        </button>
        {home.first && (
          <button type="button" className="btn" onClick={() => rows.fit(null)}>
            Show the rest
          </button>
        )}
      </div>
      <p className="dim">It stays in the menu bar and counts what comes in.</p>
      <h2>What you said today</h2>
      <ul>
        {said.map((s) => (
          <li key={s.key}>
            <button type="button" onClick={() => moves.openRef(refOf(s.raw), null, s.raw)}>
              <b>{s.raw.title}</b>
              <span>
                {didWords(s)} · {called(s.key)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {own.length > 0 && (
        <>
          <h2>Your own that wait for you</h2>
          <ul>
            {own.slice(0, MOST).map(({ pr, step }) => (
              <li key={pr.key}>
                <button type="button" onClick={() => moves.openRef(refOf(pr.raw))}>
                  <b>{pr.title}</b>
                  <span>
                    {step} · {called(pr.key)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {own.length > MOST && (
            <button type="button" className="btn sm bare" onClick={() => moves.show('mine')}>
              And {own.length - MOST} more
            </button>
          )}
        </>
      )}
      <ShowsLess calm={sift.calm} />
    </section>
  );
}
