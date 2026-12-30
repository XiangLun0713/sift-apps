import { memo, type ReactNode } from 'react';
import { ago, Chevron, Grain, num } from './bits';
import { time } from './day/glance';
import {
  ACTIVE,
  type Group,
  type Item,
  type Known,
  MINE,
  mineGroupOf,
  opened,
  size,
  type Sort,
  sortItems,
  updated,
} from './groups';
import { Key } from './Key';
import { called, type Pr } from './model';
import { sameVersion } from './plugins/asked';
import { RowWords } from './plugins/RowWords';
import { Waits } from './Waits';

export type View = 'queue' | 'mine';
export type Section = { id: string; name: string | null; items: Item[] };
const GROUPS: [Group, string][] = [
  ['reply', 'Waiting for your reply'],
  ['again', 'Changed since your review'],
  ['fast', 'Fast lane'],
  ['read', 'Needs a proper read'],
  ['author', 'Waiting on the author'],
  ['enough', 'Already has enough approvals'],
  ['team', 'Team requests'],
  ['later', 'Snoozed'],
];
export const OPEN_AT_FIRST: string[] = [...ACTIVE, ...MINE.map(([g]) => g)];

/** Saved lists of open groups are older than this group, so for this one the list says that it is folded. */
const FIRST = 'unblocks';
export const isOpen = (s: Section, open: string[]) => s.name === null || open.includes(s.id) !== (s.id === FIRST);
/** The same list, with this group open. A PR of the group can also be in the first one, so that opens too. */
export const opening = (open: string[], id: string) => [...new Set([...open.filter((x) => x !== FIRST), id])];
/** Where Sift goes on to after a decision. */
export const needsYou = (s: Section) => s.id === 'all' || s.id === FIRST || (ACTIVE as string[]).includes(s.id);

export function sections(view: View, items: Item[], sort: Sort, flat: boolean, known: Known): Section[] {
  const pick = (id: string, name: string | null, test: (i: Item) => boolean) => ({
    id,
    name,
    items: sortItems(items.filter(test), sort, known),
  });
  const first = (i: Item) =>
    !flat && ACTIVE.includes(i.group) && (sort === 'unsure' || (sort === 'unblocks' && !!known.unblocks[i.id]));
  const all =
    view === 'mine'
      ? flat
        ? [pick('all', null, () => true)]
        : MINE.map(([g, name]) => pick(g, name, (i) => mineGroupOf(i.prs[0]!) === g))
      : [
          ...(flat ? [pick('all', null, (i) => ACTIVE.includes(i.group))] : []),
          pick(FIRST, sort === 'unsure' ? 'Least sure first' : 'Unblocks others', first),
          ...GROUPS.filter(([g]) => !flat || !ACTIVE.includes(g)).map(([g, name]) =>
            pick(g, name, (i) => i.group === g && !first(i)),
          ),
        ];
  return all.filter((s) => s.items.length);
}

export const isStack = (i: Item) => i.prs.length > 1;
/** What J and K walk through: every row that shows. */
export function rowIds(list: Section[], open: string[], selected: string | null): string[] {
  return list
    .filter((s) => isOpen(s, open))
    .flatMap((s) => s.items)
    .flatMap((i) => (!isStack(i) ? [i.id] : [`stack:${i.id}`, ...(shows(i, selected) ? i.prs.map((p) => p.key) : [])]));
}
const shows = (i: Item, selected: string | null) =>
  selected === `stack:${i.id}` || i.prs.some((p) => p.key === selected);

type Props = {
  view: View;
  list: Section[];
  open: string[];
  selected: string | null;
  sort: Sort;
  sorts: [Sort, string][];
  flat: boolean;
  count: number;
  note: string;
  /** Set until the first list is there, because no number is true before that. */
  waits: 'waits' | 'stuck' | null;
  done: Record<string, string>;
  drafts: Record<string, string>;
  titles: Record<string, string>;
  /** The last words on the second line of a row. */
  about(i: Item): string;
  /** Which of its own tools stand at the head. */
  has(tool: 'sort' | 'groups'): boolean;
  /** Only who wrote it and how long it takes, under the title. */
  short: boolean;
  /** Beside the arrows. */
  menu?: ReactNode;
  /** What this view adds to the head of the list. */
  tools?: ReactNode;
  onOpen(id: string): void;
  onSelect(id: string): void;
  onStep(by: 1 | -1): void;
  onSort(sort: Sort): void;
  onFlat(flat: boolean): void;
  /** Said when no PR is in the list. */
  empty: string;
  /** Below the PRs, and at the foot of the column. */
  more: ReactNode;
  foot: ReactNode;
};

type RowProps = {
  id: string;
  pr: Pr;
  risk: Item['risk'];
  title: string;
  said: string;
  draft: string | undefined;
  about: string;
  value: string;
  done: boolean;
  on: boolean;
  onSelect(id: string): void;
};
/** A PR by itself. It is given all of its words, so that a key draws the two rows it changes and not the whole list. */
export const PrRow = memo(
  function PrRow({ id, pr, risk, title, said, draft, about, value, done, on, onSelect }: RowProps) {
    return (
      <button
        type="button"
        data-pr={id}
        className={`row${done ? ' out' : ''}`}
        aria-current={on}
        onClick={() => onSelect(id)}
      >
        <span className="g">
          <Grain risk={risk} />
        </span>
        <span className="t">{title}</span>
        <span className="s">
          <span>
            {said}
            {draft && <b> · {draft}</b>}
            {about}
          </span>
          <RowWords pr={pr} />
          <span>{value}</span>
        </span>
      </button>
    );
  },
  ({ pr, ...a }, { pr: now, ...b }) =>
    sameVersion(pr, now) && (Object.keys(b) as (keyof typeof b)[]).every((k) => a[k] === b[k]),
);

export function List(p: Props) {
  const value = (i: Item) => {
    if (p.sort === 'small' || p.sort === 'large') return `${num(size(i))} lines`;
    if (p.sort === 'newest' || p.sort === 'oldest') return ago(opened(i));
    return p.sort === 'updated' || p.view === 'mine' ? ago(updated(i)) : `${time(i)} min`;
  };
  const about = (i: Item) => {
    const words = p.short && p.view === 'queue' && p.sort === 'suggested' ? '' : p.about(i);
    return words && ` · ${words}`;
  };
  const row = (i: Item) => {
    const first = i.prs[0]!;
    if (!isStack(i))
      return (
        <PrRow
          key={i.id}
          id={i.id}
          pr={first}
          risk={i.risk}
          title={first.title}
          said={p.view === 'mine' ? called(first.key) : p.short ? first.author : `#${first.n} · ${first.author}`}
          draft={p.drafts[i.id]}
          about={about(i)}
          value={value(i)}
          done={!!p.done[i.id]}
          on={p.selected === i.id}
          onSelect={p.onSelect}
        />
      );
    const id = `stack:${i.id}`;
    return (
      <div key={i.id}>
        <button type="button" className="row" aria-current={p.selected === id} onClick={() => p.onSelect(id)}>
          <span className="g">
            <Grain risk={i.risk} />
          </span>
          <span className="t">{p.titles[i.id] ?? first.title}</span>
          <span className="s">
            <span>
              {`Stack of ${i.prs.length} · ${first.author}`}
              {about(i)}
            </span>
            <span>{value(i)}</span>
          </span>
          <span className="bars">
            {i.prs.map((x) => (
              <i
                key={x.key}
                className={p.done[x.key] ? 'done' : x.ci === 'failing' ? 'bad' : x.key === p.selected ? 'cur' : ''}
              />
            ))}
          </span>
        </button>
        {shows(i, p.selected) && (
          <div className="kids">
            {i.prs.map((x) => (
              <button
                type="button"
                key={x.key}
                className={`row${p.done[x.key] ? ' out' : ''}`}
                aria-current={p.selected === x.key}
                onClick={() => p.onSelect(x.key)}
              >
                <span className="g">
                  <Grain risk={x.risk} />
                </span>
                <span className="t">
                  {x.title}
                  {p.drafts[x.key] && <b className="dim"> · {p.drafts[x.key]}</b>}
                </span>
                <RowWords pr={x} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <nav id="list">
      <div id="lhead">
        <div className="tot">
          {/* Its height is there from the start. */}
          <b>{p.waits ? '\u200b' : p.count}</b>
          <span>{p.waits === 'waits' ? 'Reading your list' : p.waits ? 'No list yet' : p.note}</span>
          <span className="sp" />
          <span className="step kj">
            <button type="button" title="Previous PR" onClick={() => p.onStep(-1)}>
              <Key id="previousPr" />
            </button>
            <button type="button" title="Next PR" onClick={() => p.onStep(1)}>
              <Key id="nextPr" />
            </button>
          </span>
          {p.menu}
        </div>
        {p.has('sort') && (
          <label className="sortb">
            Sort:{' '}
            <select value={p.sort} onChange={(e) => p.onSort(e.target.value as Sort)}>
              {p.sorts.map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
            <span className="dim">▾</span>
          </label>
        )}
        {p.has('groups') && (
          <label className="sortb">
            <input type="checkbox" checked={!p.flat} onChange={(e) => p.onFlat(!e.target.checked)} /> Groups
          </label>
        )}
        {p.tools}
      </div>
      <div id="rows" className="scroll">
        {p.waits === 'waits' && <Waits says="Asking GitHub for your PRs" shape="rows" rows={6} />}
        {p.list.map((s) => (
          <section key={s.id}>
            {s.name && (
              <button type="button" className="grp" aria-expanded={isOpen(s, p.open)} onClick={() => p.onOpen(s.id)}>
                {s.name}
                <em>{s.items.length}</em>
                <Chevron />
              </button>
            )}
            {isOpen(s, p.open) && s.items.map(row)}
          </section>
        ))}
        {p.empty && !p.list.length && <p className="none">{p.empty}</p>}
        {p.more}
      </div>
      {p.foot}
    </nav>
  );
}
