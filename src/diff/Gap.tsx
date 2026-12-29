import { CHUNK } from '../expand';

type GapProps = {
  gap: string;
  from?: number;
  to?: number | null;
  end?: boolean;
  busy: boolean;
  onOpen(way: 'up' | 'down' | 'all'): void;
};
/** Stands where lines are left out, and opens some of them. */
export function Gap({ gap, from, to, end, busy, onOpen }: GapProps) {
  if (from === undefined || to === undefined) return <div className="hr">{gap}</div>;
  const count = to === null ? null : to - from + 1;
  const few = count !== null && count <= CHUNK;
  return (
    <div className="hr gap">
      <span className="ex">
        {!few && from > 1 && (
          <button
            type="button"
            disabled={busy}
            title="Show more below the code above"
            aria-label="Show more lines down"
            onClick={() => onOpen('down')}
          >
            ↓
          </button>
        )}
        {!few && count !== null && !end && (
          <button
            type="button"
            disabled={busy}
            title="Show more above the code below"
            aria-label="Show more lines up"
            onClick={() => onOpen('up')}
          >
            ↑
          </button>
        )}
        {few && (
          <button
            type="button"
            disabled={busy}
            title="Show these lines"
            aria-label="Show these lines"
            onClick={() => onOpen('all')}
          >
            ↕
          </button>
        )}
      </span>
      {count !== null && (
        <button type="button" className="all" disabled={busy} onClick={() => onOpen('all')}>
          {few ? `${count} hidden ${count === 1 ? 'line' : 'lines'}` : `Show all ${count} hidden lines`}
        </button>
      )}
      <span>{gap === '…' ? '' : gap}</span>
    </div>
  );
}
