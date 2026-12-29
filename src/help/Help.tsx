import { useEffect, useRef, useState } from 'react';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { Sheet } from '../Sheet';
import type { Card } from './card';
import { CardView } from './CardView';
import { cardOf, CARDS, cardsFor, GROUPED, keysFor } from './find';
import { KeyRow, KeySet } from './KeySet';
import { Left } from './Left';
import { nextTip } from './tried';
import { wayTo } from './way';
import './help.css';

/** A few keys beside the cards. All of them are in the second part. */
const FEW = 5;
/** Open before you choose one. */
const FIRST = 'review-a-pr';

type Props = { sift: Sift; features: Features; keys: boolean; onClose(): void };
/** What you can do in Sift, and how. The keys are its second part, and both are searched by words or by a key. */
export function Help({ sift, features, keys, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(sift.sheet.typed || FIRST);
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => input.current?.focus(), []);
  const cards = cardsFor(query);
  const found = keysFor(query);
  const card = cards.find((c) => c.id === chosen) ?? cards[0];
  const way = card && wayTo(sift, features, card);
  const typed = query.trim();
  const few = typed && !keys ? found.groups.flatMap((g) => g.rows).slice(0, FEW) : [];
  useEffect(() => {
    body.current?.querySelector('.helplist [aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the row to show is the one just chosen
  }, [card?.id]);
  const show = (id: string) => {
    setQuery('');
    setChosen(id);
  };
  const row = (c: Card) => (
    <li key={c.id}>
      <button type="button" aria-current={c === card} onClick={() => setChosen(c.id)}>
        {c.title}
      </button>
    </li>
  );
  const keyRows = few.length > 0 && (
    <section>
      <h4>Keys</h4>
      <ul>
        {few.map(([what, ...ids]) => (
          <KeyRow key={what} what={what} ids={ids} />
        ))}
      </ul>
    </section>
  );
  return (
    <Sheet name={keys ? 'Keys' : 'Help'} className="ask wide help" onClose={onClose}>
      <header>
        <h3>{keys ? 'Keys' : 'Help'}</h3>
        <span className="seg">
          <button type="button" aria-pressed={!keys} onClick={() => sift.sheet.setPanel('help')}>
            How to
          </button>
          <button type="button" aria-pressed={keys} onClick={() => sift.sheet.setPanel('keys')}>
            Keys
          </button>
        </span>
      </header>
      <input
        ref={input}
        className="field"
        value={query}
        placeholder={keys ? 'Find a key, or what it does' : 'What do you want to do? Or press a key'}
        aria-label={keys ? 'Find a key' : 'Search the help'}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          setQuery(e.target.value);
          setChosen(e.target.value.trim() ? '' : FIRST);
          body.current?.scrollTo({ top: 0 });
        }}
        onKeyDown={(e) => {
          const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
          if (by) {
            e.preventDefault();
            if (keys) return body.current?.scrollBy({ top: 60 * by });
            const next = card && cards[cards.indexOf(card) + by];
            if (next) setChosen(next.id);
          }
          if (e.key === 'Enter' && !keys) {
            e.preventDefault();
            if (!e.repeat) way?.run();
          }
        }}
      />
      {keys ? (
        <div className="scroll" ref={body}>
          <KeySet found={found} />
        </div>
      ) : (
        <div className="how-to" ref={body}>
          <nav className="helplist scroll" aria-label="Cards">
            {found.byKey && keyRows}
            {!typed && <Left sift={sift} />}
            {typed ? (
              <ul>{cards.map(row)}</ul>
            ) : (
              GROUPED.map(({ name, cards: all }) => (
                <section key={name}>
                  <h4>{name}</h4>
                  <ul>{all.map(row)}</ul>
                </section>
              ))
            )}
            {!cards.length && <p className="mid">No card fits this. Try another word.</p>}
            {!found.byKey && keyRows}
          </nav>
          <div className="scroll">
            {card && <CardView key={card.id} card={cardOf(card.id)!} way={way ?? null} onCard={show} />}
          </div>
          <footer>
            <button type="button" className="btn sm" onClick={() => show(nextTip(CARDS, sift.config).id)}>
              Something I haven't tried
            </button>
            <button type="button" className="btn sm" onClick={() => sift.sheet.setPanel(sheetOf('pretend'))}>
              Press keys without doing anything
            </button>
          </footer>
        </div>
      )}
    </Sheet>
  );
}
