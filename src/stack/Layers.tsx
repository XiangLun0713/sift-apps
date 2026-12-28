import type { Stack } from '../api';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { keyOf, type Pr, type RawPr } from '../model';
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

type Props = { sift: Sift; stack: Named; error?: string; current?: string; onGo(key: string): void };
/** Every layer, the top one first, as they stand on each other. */
export function Layers({ sift: { queue }, stack, error, current, onGo }: Props) {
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
          .map(({ p }) => (
            <button type="button" key={p.key} aria-current={p.key === current} onClick={() => onGo(p.key)}>
              <b>{p.title}</b>
              <span>
                #{p.n} · {p.author} · {num(p.lines)} {p.lines === 1 ? 'line' : 'lines'} · {word(p, queue.me)}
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
export function WholeBrief({ sift, own }: { sift: Sift; own: StackState }) {
  if (!own.open) return null;
  const { known, whole = soFar(known) } = own.open;
  const apart = own.change?.files.filter((f) => f.pieces.length > 1).length ?? 0;
  const { skipped = 0 } = own.change ?? {};
  return (
    <>
      <div className="meta">
        <span>{own.open.raw.repository.name}</span>
        {own.open.whole && <span>{own.layers.length} open PRs</span>}
      </div>
      <h1>The whole stack</h1>
      <p className="mid">Read as one change. Press a PR above the code to comment on that line in its own PR.</p>
      <h2>Layers</h2>
      <Layers sift={sift} stack={whole} current={keyOf(own.open.raw)} onGo={own.goLayer} />
      {skipped > 0 && (
        <p className="note">
          <b>{num(skipped)}</b>{' '}
          {skipped === 1 ? 'line that a later PR replaces is' : 'lines that a later PR replaces are'} left out.
        </p>
      )}
      {apart > 0 && (
        <p className="note">
          In {apart === 1 ? 'one file' : `${apart} files`} the layers do not fit together, so each is shown by itself.
        </p>
      )}
    </>
  );
}
