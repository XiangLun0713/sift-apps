import { Fragment } from 'react';
import { Chevron } from '../bits';
import { ListMore } from '../calm/menus';
import { left, TIMES } from '../day/fit';
import { sheetOf } from '../feature';
import { type Sort, SORTS, sortsOf } from '../groups';
import { slowOnes } from '../own/words';
import { type BarItem, BarMenu } from './BarMenu';
import type { Features } from './useFeatures';
import './head.css';
import type { Sift } from './useSift';

const ORDERS: Partial<Record<Sort, string>> = { unblocks: 'by who it unblocks', unsure: 'least sure first' };
const orderOf = (sort: Sort) => ORDERS[sort] ?? `${SORTS[sort].toLowerCase()} first`;

/** All that changes what the list shows: one group, what fits your time, the order, and whether it has groups. */
function choices({ rows }: Sift): BarItem[] {
  const { view, only, fitted, groups, choose, fit, sorts, sortBy, flats, setFlats, known } = rows;
  return [
    { name: 'Everything', on: !only && !fitted, run: () => choose(null) },
    ...groups.map((g) => ({
      name: g.name!,
      says: String(g.items.length),
      on: only === g.id,
      run: () => choose(g.id),
    })),
    ...(view === 'queue' ? TIMES : []).map((t, i) => ({
      name: `What fits in ${t} min`,
      line: !i,
      on: fitted?.time === t,
      run: () => fit(t),
    })),
    {
      name: 'Sort',
      says: SORTS[sorts[view]],
      line: true,
      menu: sortsOf(view, known).map(([s, name]) => ({ name, on: sorts[view] === s, run: () => sortBy(s) })),
    },
    {
      name: 'In groups',
      flips: true,
      on: !flats[view],
      run: () => setFlats((o) => ({ ...o, [view]: !o[view] })),
    },
  ];
}

/** How many of yours a reviewer has had for a day, and the way to one message about them. */
export function Slow({ sift: { queue, sheet } }: { sift: Sift }) {
  const slow = slowOnes(
    queue.mine.flatMap((i) => i.prs),
    queue.now,
  ).length;
  return slow > 0 ? (
    <button
      type="button"
      className="btn sm bare slow"
      title="Write one message about all that have waited a day"
      onClick={() => sheet.setPanel(sheetOf('own'))}
    >
      {slow} slow
    </button>
  ) : null;
}

/** One line over the list. Its title says what you see, and opens what changes that. */
export function ListHead({ sift, features }: { sift: Sift; features: Features }) {
  const { queue, rows, calm } = sift;
  const { view, only, fitted, choose, groups } = rows;
  const more = !calm.all && <ListMore sift={sift} features={features} />;
  // Before the first list, there is nothing to choose from and no number is true.
  if (queue.blank)
    return (
      <>
        <span className="lht">
          <b>{queue.blank === 'waits' ? 'Reading your list' : 'No list yet'}</b>
        </span>
        <span className="lhs" />
        {more}
      </>
    );
  const sort = rows.sorts[view];
  const order = sort !== 'suggested' && orderOf(sort);
  const group = groups.find((g) => g.id === only);
  const title = group?.name ?? (fitted && view === 'queue' ? `Fits in ${fitted.time} min` : 'Everything');
  const { count, time } = left(rows.queued, queue.doneNow);
  // What changes your list is never out of sight, so the order comes before what is only good to know.
  const said = order
    ? group
      ? SORTS[sort].toLowerCase()
      : order
    : group
      ? group.items.length
      : view === 'mine'
        ? ''
        : fitted
          ? `${count} left`
          : time;
  return (
    <Fragment key={view}>
      <BarMenu
        name={`Show in the list: ${title}${order ? `, ${order}` : ''}`}
        className="lht"
        items={() => choices(sift)}
      >
        <b>{title}</b>
        <Chevron />
      </BarMenu>
      {title !== 'Everything' && !order && (
        <button type="button" className="btn sm bare ico" aria-label="Show the whole list" onClick={() => choose(null)}>
          ×
        </button>
      )}
      <span className="lhs">{said}</span>
      {only === 'reviewer' && <Slow sift={sift} />}
      {more}
    </Fragment>
  );
}
