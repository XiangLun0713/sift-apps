import type { ReactNode } from 'react';
import type { Sift } from '../app/useSift';
import { pageOf } from '../shell/slots';
import { idOf } from './item';
import { aboutKind, type Kind } from './kinds';
import { setView, useOrigin } from './store';

export const PAGE = pageOf('market', 'market');

type ToProps = { sift: Pick<Sift, 'moves'>; kind: Kind; children?: ReactNode };
/** Goes from the page where you have things of one kind to those that others made. */
export const ToMarket = ({ sift, kind, children }: ToProps) => (
  <button
    type="button"
    className="btn sm"
    onClick={() => {
      setView({ kind, words: '', picked: null, send: false });
      sift.moves.openPage(PAGE);
    }}
  >
    {children ?? `Browse ${aboutKind(kind).name.toLowerCase()} by others`}
  </button>
);

/** Says that there is a newer version of one of yours, and leads to what differs. Nothing is taken by itself. */
export function Newer({ sift, kind, id }: { sift: Pick<Sift, 'moves'>; kind: Kind; id: string | number }) {
  const newer = useOrigin(kind, id)?.newer;
  if (!newer) return null;
  return (
    <div className="newer">
      <span>The marketplace has a newer version.</span>
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          setView({ kind: 'all', words: '', picked: idOf(newer), send: false });
          sift.moves.openPage(PAGE);
        }}
      >
        See what differs
      </button>
    </div>
  );
}
