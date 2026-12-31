import type { Stack } from '../api';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { StackBrief } from '../brief/StackBrief';
import { keyOf, type Pr, type RawPr } from '../model';
import { and } from './ties';
import type { Own } from './useLayers';
import type { StackState } from './useStack';

const word = (p: Pr, me: string) => {
  if (p.raw.state !== 'OPEN') return p.raw.state === 'MERGED' ? 'Merged' : 'Closed';
  if (p.raw.isDraft) return 'Draft';
  if (p.ci === 'failing') return 'CI failing';
  if (p.raw.reviewDecision === 'APPROVED') return 'Approved';
  if (p.author === me) return 'Yours';
  return p.byName ? 'Waits for you' : 'In review';
};

/** Without a base, GitHub has not named every layer yet. */
type Named = Omit<Stack, 'base'> & { base?: string };
const soFar = (known: RawPr[]): Named => ({ layers: known.map((pr) => ({ pr, behind: null })), forks: false });

type Props = {
  sift: Sift;
  stack: Named;
  error?: string;
  current?: string;
  /** What you just said about each. */ said?: string[];
  onGo(key: string): void;
};
/** Every layer, the top one first, as they stand on each other. */
export function Layers({ sift: { queue }, stack, error, current, said, onGo }: Props) {
  // One by one, because `build` ties the PRs it gets to each other.
  const prs = stack.layers.map((l) => ({ ...l, p: queue.build([l.pr])[0]! }));
  const late = prs.flatMap((l, i) =>
    l.behind
      ? [
          `#${l.p.n} does not have ${l.behind === 1 ? 'the newest commit' : `${num(l.behind)} commits`} of #${prs[i - 1]!.p.n} yet.`,
        ]
      : [],
  );
  return (
    <>
      <div className="layers">
        {prs
          .map(({ p }, n) => (
            <button type="button" key={p.key} aria-current={p.key === current} onClick={() => onGo(p.key)}>
              <b>{p.title}</b>
              <span>
                #{p.n} · {p.author} · {num(p.lines)} {p.lines === 1 ? 'line' : 'lines'} ·{' '}
                {said?.[n] || word(p, queue.me)}
              </span>
            </button>
          ))
          .reverse()}
      </div>
      <p className="mid">
        {stack.base
          ? `Goes into ${stack.base}, from the bottom up.`
          : (error ?? 'Reading the other layers from GitHub.')}
      </p>
      {stack.forks && (
        <p className="mid">More than one PR stands on #{prs.at(-1)!.p.n}, so the stack is shown up to there.</p>
      )}
      {late.map((l) => (
        <p className="unr" key={l}>
          {l}
        </p>
      ))}
    </>
  );
}

/** The stack under its line in the brief. The code stays that of the PR you are on until you press the button. */
export function StackSection({ sift, own }: { sift: Sift; own: StackState }) {
  const { stack = soFar(own.known), error } = own.asked ?? {};
  return (
    <>
      <Layers sift={sift} stack={stack} error={error} current={sift.rows.pr?.key} onGo={own.goLayer} />
      <button type="button" className="btn" onClick={own.readWhole}>
        Read as one change
      </button>
    </>
  );
}

/** The second column while the whole stack is read. */
export function WholeBrief({ sift, own }: { sift: Sift; own: Own }) {
  if (!own.open) return null;
  const { known, whole = soFar(known) } = own.open;
  const apart = own.change?.files.filter((f) => f.pieces.length > 1).length ?? 0;
  const { by } = own;
  const item = sift.rows.stack;
  // Where a stack splits, this is one way up, and the PRs of the other are not in it.
  const others = (item?.prs.map((p) => p.raw) ?? known).filter(
    (r) => r.state === 'OPEN' && !whole.layers.some((l) => keyOf(l.pr) === keyOf(r)),
  );
  // A merged layer is on this list too, and has no answer of yours here.
  const openSaid = whole.layers.map((l) => by.said[by.prs.findIndex((p) => p.key === keyOf(l.pr))] ?? '');
  const seams = by.lights.filter((l) => l.seam).length;
  return (
    <>
      {item ? (
        <StackBrief
          item={item}
          said={sift.claude.stacks[item.id]}
          take={sift.reading.take}
          onTake={sift.reading.setTake}
          onSelect={sift.moves.select}
          whole
        />
      ) : (
        <>
          <div className="meta">
            <span>{own.open.raw.repository.name}</span>
            {own.open.whole && <span>{own.layers.length} open PRs</span>}
          </div>
          <h1>The whole stack</h1>
        </>
      )}
      <p className="mid">
        Read as one change. You answer each PR by itself, and a comment goes to the PR that wrote the line.
      </p>
      <h2>Layers</h2>
      <Layers
        sift={sift}
        stack={whole}
        current={item ? by.prs[by.now]?.key : keyOf(own.open.raw)}
        said={openSaid}
        onGo={own.goLayer}
      />
      {others.length > 0 && (
        <p className="unr">Not in this change: {and(others.map((r) => `#${r.number}`))}, which the stack has too.</p>
      )}
      {own.rebase.can && (
        <>
          <button type="button" className="btn" onClick={own.rebase.go}>
            {own.rebase.on ? 'Rebase in the terminal' : 'Turn on the terminal to rebase'}
          </button>
          <p className="mid">
            Every PR here is yours. Sift types <code>gh stack rebase</code> in its terminal, and you press ⏎.
          </p>
        </>
      )}
      {seams > 0 && (
        <p className="note">
          In {seams === 1 ? 'one place' : `${num(seams)} places`} a later PR changes again what an earlier one did. You
          go there first.
        </p>
      )}
      {[...by.ties].map(([low, highs]) => {
        const p = by.prs[low];
        if (!p || p.own || by.said[low]) return null;
        const numbers = [...highs.keys()].filter((n) => by.said[n] !== 'Approved').map((n) => `#${by.prs[n]!.n}`);
        if (!numbers.length) return null;
        return (
          <label key={p.key} className="tie">
            <input type="checkbox" checked={!by.isApart(low)} onChange={(e) => by.setApart(low, !e.target.checked)} />
            Say in my approval of #{p.n} that it is fine only together with {and(numbers)}
          </label>
        );
      })}
      {apart > 0 && (
        <p className="note">
          In {apart === 1 ? 'one file' : `${apart} files`} the layers do not fit together, so each is shown by itself.
        </p>
      )}
    </>
  );
}
