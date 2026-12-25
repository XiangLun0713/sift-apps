import { aboutOf } from '../day/glance';
import { sheetOf } from '../feature';
import { merging } from '../groups';
import { List } from '../List';
import type { Pr } from '../model';
import { agentOf, moveOf } from '../own/move';
import { ExtraGroups } from '../shell/ExtraGroups';
import { PageList } from '../shell/PageList';
import { Strip } from '../shell/Strip';
import { isPage } from '../shell/slots';
import { untilWords } from '../snooze';
import { undecided } from '../talk';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** The word beside a PR in the list. The last one that applies wins. */
const marksOf = ({ queue, own, drafts, drafting }: Sift): Record<string, string> =>
  Object.fromEntries([
    ...queue.items
      .filter((i) => i.group === 'later')
      .flatMap((i) => i.prs.map((p) => [p.key, untilWords(queue.snoozes[p.key]!, new Date(queue.now))] as const)),
    ...queue.mine.flatMap(({ prs: [p] }) => (merging(p!.raw) ? [[p!.key, merging(p!.raw)] as const] : [])),
    ...Object.entries(own.acted).map(([k, what]) => [k, what.toLowerCase()] as const),
    ...Object.entries(drafts.drafts).map(
      ([k, d]) => [k, undecided(d).length ? `${undecided(d).length} to check` : 'draft'] as const,
    ),
    ...Object.keys(drafting.drafting).map((k) => [k, 'drafting'] as const),
  ]);

/** What a row of yours says last: the agent that opened it, and the next step unless you have just taken it. */
const nextOf = ({ queue, own }: Sift, p: Pr) =>
  [agentOf(p.raw), !own.acted[p.key] && !queue.doneNow[p.key] && !p.raw.isInMergeQueue && moveOf(p).step]
    .filter(Boolean)
    .join(' · ');

/** The first column: the queue, your own PRs, or the settings pages. */
export function ListColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { queue, rows, moves, claude } = sift;
  const { view, sorts, setSorts, flats, setFlats } = rows;
  const { count, mine } = queue;
  const inDraft = mine.filter((i) => i.prs[0]!.raw.isDraft).length;
  const foot = <Strip sift={sift} features={features} />;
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
      tools={
        view === 'mine' && (
          <button type="button" className="sortb" onClick={() => sift.sheet.setPanel(sheetOf('own'))}>
            Digest
          </button>
        )
      }
      sort={sorts[view]}
      flat={flats[view]}
      count={view === 'mine' ? mine.length : count}
      note={view === 'mine' ? `open, ${inDraft} in draft` : count === 1 ? 'needs your review' : 'need your review'}
      onOpen={(id) => rows.setOpen((o) => toggle(o, id))}
      onSelect={moves.select}
      onStep={moves.step}
      onSort={(s) => setSorts((o) => ({ ...o, [view]: s }))}
      onFlat={(f) => setFlats((o) => ({ ...o, [view]: f }))}
      more={<ExtraGroups sift={sift} features={features} />}
      foot={foot}
    />
  );
}
