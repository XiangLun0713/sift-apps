import { ListMore } from '../calm/menus';
import { aboutOf } from '../day/glance';
import { left, TimeChoice } from '../day/TimeChoice';
import { sheetOf } from '../feature';
import { merging, sortsOf } from '../groups';
import { List } from '../List';
import type { Pr } from '../model';
import { agentOf, daysOf } from '../own/move';
import { ExtraGroups } from '../shell/ExtraGroups';
import { PageList } from '../shell/PageList';
import { isPage } from '../shell/slots';
import { Strip } from '../shell/Strip';
import { untilWords } from '../snooze';
import { undecided } from '../talk';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** The word beside a PR in the list. The last one that applies wins. */
const marksOf = ({ queue, rows, guards, own, drafts, drafting, notices }: Sift): Record<string, string> =>
  Object.fromEntries([
    ...Object.entries(rows.known.unseen ?? {}).map(([k, since]) => [k, `waits ${daysOf(since, queue.now)}`] as const),
    ...queue.items.flatMap((i) =>
      i.prs.filter((p) => guards.hits(p).length).map((p) => [p.key, 'guarded line'] as const),
    ),
    ...queue.items
      .filter((i) => i.group === 'later')
      .flatMap((i) => i.prs.map((p) => [p.key, untilWords(queue.snoozes[p.key]!, new Date(queue.now))] as const)),
    ...queue.mine.flatMap(({ prs: [p] }) => (merging(p!.raw) ? [[p!.key, merging(p!.raw)] as const] : [])),
    ...Object.entries(own.acted).map(([k, what]) => [k, what.toLowerCase()] as const),
    ...Object.entries(drafts.drafts).map(
      ([k, d]) => [k, undecided(d).length ? `${undecided(d).length} to check` : 'draft'] as const,
    ),
    ...Object.keys(notices.outbox.down).map((k) => [k, 'not sent yet'] as const),
    ...Object.keys(drafting.drafting).map((k) => [k, 'drafting'] as const),
  ]);

/** What a row of yours says last: the agent that opened it, and the next step unless you have just taken it. */
const nextOf = ({ queue, own, next }: Sift, p: Pr) =>
  [agentOf(p.raw), !own.acted[p.key] && !queue.doneNow[p.key] && !p.raw.isInMergeQueue && next.of(p).says]
    .filter(Boolean)
    .join(' · ');

/** The first column: the queue, your own PRs, or the settings pages. */
export function ListColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { queue, rows, moves, claude, calm } = sift;
  const { view, sorts, sortBy, fitted, flats, setFlats } = rows;
  const { mine } = queue;
  const { count, words } = left(rows.queued, queue.doneNow, !!fitted || !calm.all);
  const inDraft = mine.filter((i) => i.prs[0]!.raw.isDraft).length;
  const foot = <Strip sift={sift} features={features} />;
  /** Tools that are at work now. What changes your list is never out of sight. */
  const works = { sort: sorts[view] !== 'suggested', groups: flats[view] };
  if (isPage(rows.selected)) return <PageList sift={sift} features={features} foot={foot} />;
  return (
    <List
      view={view}
      list={rows.shown}
      open={rows.open}
      selected={rows.selected}
      done={queue.doneNow}
      drafts={marksOf(sift)}
      titles={claude.titles}
      about={(i) => (view === 'mine' ? nextOf(sift, i.prs[0]!) : aboutOf(i, sorts.queue, rows.known))}
      sort={sorts[view]}
      sorts={sortsOf(view, rows.known)}
      flat={flats[view]}
      count={view === 'mine' ? mine.length : count}
      note={view === 'mine' ? `open, ${inDraft} in draft` : words}
      short={!calm.all}
      waits={queue.blank}
      menu={!calm.all && <ListMore sift={sift} features={features} />}
      has={(tool) => works[tool] || calm.has(tool)}
      tools={
        view === 'queue'
          ? (fitted || calm.has('time')) && <TimeChoice sift={sift} />
          : calm.has('digest') && (
              <button type="button" className="sortb" onClick={() => sift.sheet.setPanel(sheetOf('own'))}>
                Digest
              </button>
            )
      }
      empty={view === 'queue' && fitted ? `Nothing that is ready fits in ${fitted.time} minutes.` : ''}
      onOpen={(id) => rows.setOpen((o) => toggle(o, id))}
      onSelect={moves.select}
      onStep={moves.step}
      onSort={sortBy}
      onFlat={(f) => setFlats((o) => ({ ...o, [view]: f }))}
      more={<ExtraGroups sift={sift} features={features} />}
      foot={foot}
    />
  );
}
