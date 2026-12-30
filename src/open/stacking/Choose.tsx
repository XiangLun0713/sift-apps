import { useEffect, useRef } from 'react';
import { keyOf, type RawPr } from '../../model';
import { Waits } from '../../Waits';
import { keyOfBranch } from '../branch';
import { count } from './plan';
import type { Stacking, Way } from './useStacking';

type Props = { own: Stacking };
const WAYS: [Way, string][] = [
  ['branch', 'From a branch'],
  ['prs', 'From open PRs'],
];

/** The first step: one branch and where it is cut, or open PRs and their order. */
export function Choose({ own }: Props) {
  return (
    <>
      <div className="seg">
        {WAYS.map(([way, name]) => (
          <button
            type="button"
            key={way}
            aria-pressed={own.way === way}
            onClick={way === 'prs' ? own.fromPrs : () => own.fromBranch()}
          >
            {name}
          </button>
        ))}
      </div>
      {own.way === 'prs' ? <Prs own={own} /> : <Cuts own={own} />}
    </>
  );
}

function Cuts({ own }: Props) {
  const { at, whole, why, cuts, pushed } = own;
  const first = useRef<HTMLButtonElement>(null);
  const there = !!whole && !why;
  useEffect(() => {
    if (there) first.current?.focus();
  }, [there]);
  if (!at) return <p className="mid">You have no pushed branch without a PR. Push one, or use open PRs.</p>;
  return (
    <>
      <label>
        Branch
        <select value={keyOfBranch(at.at)} onChange={(e) => own.chooseBranch(e.target.value)}>
          {pushed.map((b) => (
            <option key={keyOfBranch(b.at)} value={keyOfBranch(b.at)}>
              {b.at.branch} in {b.at.repo}
            </option>
          ))}
        </select>
      </label>
      {own.failed && <p className="minus">{own.failed}</p>}
      {!whole && !own.failed && <Waits says="Getting the commits from GitHub" shape="rows" />}
      {why && <p className="unr">{why}</p>}
      {there && (
        <>
          <p className="mid">
            The oldest commit is first, at the bottom of the stack. Cut where the next PR starts.{' '}
            {count(own.cut.length, 'layer')} now.
          </p>
          <ol className="scroll cuts">
            {whole.commits.map(({ oid, text }, i) => {
              const title = text.split('\n')[0]!;
              const is = cuts.includes(oid);
              return (
                <li key={oid}>
                  <p>{title}</p>
                  {i < whole.commits.length - 1 && (
                    <button
                      type="button"
                      ref={i ? undefined : first}
                      data-at={oid}
                      aria-pressed={is}
                      aria-label={`Cut after “${title}”`}
                      onClick={() => own.toggleCut(oid)}
                    >
                      <span>{is ? 'A new PR starts here' : 'Cut here'}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}

function Prs({ own }: Props) {
  const { offered, chosen, repos } = own;
  const list = useRef<HTMLOListElement>(null);
  /** The PR that was just moved. Its row takes the cursor along. */
  const moved = useRef('');
  const focus = (key: string) => list.current?.querySelector<HTMLElement>(`[data-at="${CSS.escape(key)}"]`)?.focus();
  useEffect(() => list.current?.querySelector<HTMLElement>('[data-at]')?.focus(), []);
  useEffect(() => {
    if (moved.current) focus(moved.current);
    moved.current = '';
  });
  if (!repos.length)
    return <p className="mid">This needs two open PRs of yours in one repository that are not in a stack yet.</p>;
  const move = (r: RawPr, by: 1 | -1) => {
    moved.current = keyOf(r);
    own.move(r, by);
  };
  return (
    <>
      {repos.length > 1 && (
        <label>
          Repository
          <select value={own.repo} onChange={(e) => own.chooseRepo(e.target.value)}>
            {repos.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      )}
      <p className="mid">Choose the PRs, the bottom one first. ⌥↑ and ⌥↓ move the one you are on.</p>
      <ol className="scroll picks" ref={list}>
        {offered.map((r) => {
          const at = chosen.indexOf(r);
          return (
            <li key={keyOf(r)}>
              <button
                type="button"
                data-at={keyOf(r)}
                aria-pressed={at >= 0}
                onClick={() => own.take(r)}
                onKeyDown={(e) => {
                  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                  e.preventDefault();
                  move(r, e.key === 'ArrowUp' ? -1 : 1);
                }}
              >
                <b className="at2">{at < 0 ? '' : at + 1}</b>
                <span>
                  {r.title}
                  <span className="mid">
                    #{r.number} · into {r.baseRefName}
                  </span>
                </span>
              </button>
              {at >= 0 && (
                <>
                  <button
                    type="button"
                    className="btn sm"
                    aria-label={`Move #${r.number} down the stack`}
                    disabled={!at}
                    onClick={() => move(r, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    aria-label={`Move #${r.number} up the stack`}
                    disabled={at === chosen.length - 1}
                    onClick={() => move(r, 1)}
                  >
                    ↓
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
