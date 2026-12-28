import { useEffect, useRef } from 'react';
import type { Offer } from './checker';

type Props = { id: string; offers: Offer[]; at: number; onTake(offer: Offer): void };
export const offerId = (list: string, i: number) => `${list}-${i}`;

/** What fits where the cursor is. The cursor stays in the text box, which says which one is chosen. */
export function Offers({ id, offers, at, onTake }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  return (
    // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- a select cannot stand under a text box that keeps the cursor
    <div ref={list} id={id} className="offers" role="listbox" aria-label="Suggestions" tabIndex={-1}>
      {offers.map((o, i) => (
        <button
          key={o.name}
          id={offerId(id, i)}
          type="button"
          tabIndex={-1}
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- the same
          role="option"
          aria-selected={i === at}
          onMouseDown={(e) => {
            e.preventDefault();
            onTake(o);
          }}
        >
          <b>{o.name}</b>
          <span title={o.type}>{o.type}</span>
        </button>
      ))}
    </div>
  );
}
