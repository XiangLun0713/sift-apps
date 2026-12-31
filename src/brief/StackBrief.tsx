import { by, spoken } from '../ai/services';
import { num, Words } from '../bits';
import type { Item } from '../groups';
import type { StackSaid } from '../reading';
import { Take } from './Take';

type StackProps = {
  item: Item;
  said: StackSaid | undefined;
  take: boolean;
  onTake(open: boolean): void;
  onSelect(id: string): void;
  /** The whole stack is beside it, so there is no need to say how to begin. */
  whole?: boolean;
};
export function StackBrief({ item, said, take, onTake, onSelect, whole }: StackProps) {
  const start =
    said?.start.flatMap((x) => {
      const p = item.prs.find((y) => y.n === x.number);
      return p ? [{ ...x, key: p.key }] : [];
    }) ?? [];
  return (
    <>
      <div className="meta">
        <span>{item.prs[0]!.repo}</span>
        <span>{item.prs[0]!.author}</span>
        <span>Stack of {item.prs.length}</span>
      </div>
      <h1>{said?.title ?? item.prs[0]!.title}</h1>
      {said ? (
        <p className="say" {...spoken()}>
          <Words>{said.summary}</Words>
        </p>
      ) : (
        !whole && <p className="mid">Read it from the bottom up. Enter opens the first PR.</p>
      )}
      {start.length > 0 && (
        <>
          <h2>Start with</h2>
          <div className="reads">
            {start.map((x) => (
              <button type="button" key={x.key} onClick={() => onSelect(x.key)}>
                <span className="w">
                  <Words>{x.why}</Words>
                </span>
                <span className="dim">#{x.number}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {said && (
        <Take
          text={said.think}
          open={take}
          onOpen={onTake}
          basis="what it said about each PR, not from the code itself."
        />
      )}
    </>
  );
}

export function StackMap({ item, onSelect }: { item: Item; onSelect(id: string): void }) {
  const max = Math.max(...item.prs.map((p) => p.lines), 1);
  return (
    <>
      <div className="dh">
        <b>The stack</b>
        <span className="sp" />
        <span>Read from the bottom up</span>
      </div>
      <div className="map">
        {item.prs
          .map((p, i) => (
            <button type="button" key={p.key} onClick={() => onSelect(p.key)}>
              <span className="mn">{i + 1}</span>
              <span className="mt">
                <b>{p.title}</b>
                <span className="mb">
                  <i style={{ width: `${(p.lines / max) * 100}%` }} />
                </span>
              </span>
              <span className="mr">
                {p.ci === 'failing' ? (
                  <span className="minus">CI failing</span>
                ) : p.reading?.hold ? (
                  <span className="unr">{by('read')} holds</span>
                ) : (
                  `${num(p.lines)} lines`
                )}
              </span>
            </button>
          ))
          .reverse()}
      </div>
    </>
  );
}
