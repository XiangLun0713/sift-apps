import type { Layers } from './useLayers';

const MOST = 8;
/** The stack as a thin strip beside the code, the top PR first. Each dot is a place to read, and goes out once you read it. */
export function Tower({ by }: { by: Layers }) {
  const { prs, lights, said, before, isOut } = by;
  const several = new Set(prs.map((p) => p.author)).size > 1;
  return (
    <nav className="tower" aria-label="PRs of the stack">
      {prs
        .map((p, n) => {
          const mine = lights.filter((l) => l.layers.includes(n));
          const left = mine.filter((l) => !isOut(l));
          const word = said[n] || (p.own ? 'Yours' : '');
          const places = !mine.length
            ? before[n] === 'nothing'
              ? 'no places to go to'
              : 'nothing new to read'
            : `${left.length} of ${mine.length} places left`;
          return (
            <button
              type="button"
              key={p.key}
              className={mine.length ? undefined : 'low'}
              aria-current={n === by.now}
              aria-label={[`#${p.n} ${p.title}`, several && `by ${p.author}`, places, word].filter(Boolean).join(', ')}
              title={p.title}
              onClick={() => {
                by.pick(n);
                const to = left[0] ?? mine[0];
                if (to) by.goRow(to.id);
              }}
            >
              <b>#{p.n}</b>
              {several && <span className="towerwho">{p.author}</span>}
              {mine.length > 0 && (
                <span className="towerdots">
                  {mine.slice(0, MOST).map((l) => (
                    <i key={l.id} className={`${isOut(l) ? 'out' : ''}${l.seam ? ' seam' : ''}`} />
                  ))}
                  {mine.length > MOST && <em>+{mine.length - MOST}</em>}
                </span>
              )}
              {word && <span className="towersays">{word}</span>}
            </button>
          );
        })
        .reverse()}
    </nav>
  );
}
