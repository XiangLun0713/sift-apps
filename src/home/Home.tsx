import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { ShowsLess } from '../calm/ShowsLess';
import { CARDS } from '../help/find';
import { nextTip } from '../help/tried';
import { Key } from '../Key';
import { pageOf } from '../shell/slots';
import { syncedWords } from '../when';
import { changedWords, othersWords, whyWords, yoursWords } from './looked';
import './home.css';

/** One PR to start with, and three places that never move. It follows your list and not the clock, and it keeps no score. */
export function Home({ sift }: { sift: Sift }) {
  const { queue, home, moves, news, sheet, next } = sift;
  const [tip] = useState(() => nextTip(CARDS, sift.config));
  const { items, mine, doneNow, now, status } = queue;
  const { first } = home;
  /** With nothing to review, there is time for your own. */
  const yours = first ? undefined : next.first;
  const away = !!status?.problem && !status.syncing;
  const synced = syncedWords(status?.synced_at ?? null, new Date(now));
  const places = [
    ['Yours to do', yoursWords(items, mine, doneNow)],
    ['What changed', changedWords(home.news)],
    ['With others', othersWords(mine, doneNow, now)],
  ] as const;
  return (
    <section className="home" aria-label="Home">
      {away && (
        <output className="away">
          GitHub did not answer. This is what Sift knew {synced}.{' '}
          <button type="button" className="btn sm" onClick={queue.sync}>
            Try again
          </button>
        </output>
      )}
      <h1>
        {first
          ? `${first.on ? 'Go on with' : 'Start with'} “${first.pr.title}”`
          : yours
            ? `Nothing to review. Yours next: “${yours.title}”`
            : 'Nothing needs you'}
      </h1>
      <p className="mid">
        {first ? whyWords(first, now) : yours ? `${next.of(yours).says}.` : 'The next review will be named here.'}
      </p>
      {first && (
        <button type="button" className="btn main" onClick={moves.openFirst}>
          {first.on ? 'Go on' : 'Start'} <Key id="go" />
        </button>
      )}
      {yours && (
        <button type="button" className="btn main" onClick={next.goYours}>
          Go to it <Key id="go" />
        </button>
      )}
      <dl className="trio">
        {places.map(([name, { says, more }]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <b>{says}</b>
              <span>{more}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="dim">As of {synced}</p>
      <ShowsLess calm={sift.calm} />
      <button type="button" className="btn sm bare tip1" onClick={() => sheet.showCard(tip.id)}>
        Not tried yet: {tip.title}
      </button>
      {news.fresh && (
        <button type="button" className="btn sm bare fresh1" onClick={() => moves.openPage(pageOf('news', 'news'))}>
          See what's new in Sift
        </button>
      )}
    </section>
  );
}
