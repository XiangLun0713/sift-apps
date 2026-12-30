import type { ReactNode } from 'react';
import { Key } from '../Key';
import { keyed } from '../keyed';
import type { KeyId } from '../keys';
import type { Card } from './card';
import { cardOf } from './find';
import { SCENES } from './scenes';
import { Show } from './Show';
import type { Way } from './way';

/** The text of a card, with the keys as you have them. */
const Told = ({ children }: { children: string }): ReactNode =>
  keyed(children.split(/(\[\w+\]|\*\*.+?\*\*|`[^`]+`)/), (t) => t).map(([key, t]) =>
    t.startsWith('[') ? (
      <Key key={key} inText id={t.slice(1, -1) as KeyId} />
    ) : t.startsWith('**') ? (
      <b key={key}>{t.slice(2, -2)}</b>
    ) : t.startsWith('`') ? (
      <code key={key}>{t.slice(1, -1)}</code>
    ) : (
      t
    ),
  );

type Props = { card: Card; way: Way | null; onCard(id: string): void };
/** What it is for, how it goes, and the way there. */
export function CardView({ card, way, onCard }: Props) {
  const scene = SCENES[card.id];
  return (
    <article className="helpcard" aria-label={card.title}>
      <h4>{card.title}</h4>
      <p className="mid">
        <Told>{card.when}</Told>
      </p>
      <ol>
        {card.steps.map((s) => (
          <li key={s}>
            <Told>{s}</Told>
          </li>
        ))}
      </ol>
      {way && (
        <p className="way">
          <button type="button" className="btn main" onClick={way.run}>
            {way.name}
          </button>
          {way.note && <span className="mid">{way.note}</span>}
        </p>
      )}
      {scene && <Show key={card.id} scene={scene} />}
      {card.needs.length > 0 && (
        <p className="first">
          <span className="mid">Read first</span>
          {card.needs.map((id) => (
            <button type="button" key={id} className="btn sm bare" onClick={() => onCard(id)}>
              {cardOf(id)!.title}
            </button>
          ))}
        </p>
      )}
    </article>
  );
}
