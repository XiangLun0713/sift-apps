import { commandsOf } from '../app/actions';
import { type BarItem, BarMenu } from '../app/BarMenu';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import type { Command } from '../Palette';
import { toolsAt } from './tools';

const toItem = ({ name, key, menu, on, run }: Command): BarItem => ({
  ...{ name, id: key, on },
  ...(menu ? { menu: menu.map(toItem) } : { run: run ?? (() => {}) }),
});
/** The tools of this place that have something to do now, under the names they have in ⌘K. */
export function itemsAt(at: 'list' | 'pr', commands: Command[]): BarItem[] {
  return toolsAt(at).flatMap((id) => {
    const c = commands.find((x) => x.tool === id && (x.run ?? x.menu));
    return c ? [toItem(c)] : [];
  });
}
const all = (sift: Sift, features: Features) => [...commandsOf(sift), ...features.actions()];

/** What you can do with the list, and with Sift itself. */
export const ListMore = ({ sift, features }: { sift: Sift; features: Features }) => (
  <BarMenu
    name="More for the list"
    className="btn sm bare ico"
    news={sift.news.fresh ? "What's new" : undefined}
    items={() => [
      ...itemsAt('list', all(sift, features)),
      { name: 'Show everything', id: 'everything', run: () => sift.calm.showAll(true) },
    ]}
  />
);
/** What you can do with this PR beside deciding about it. */
export const PrMore = ({ sift, features }: { sift: Sift; features: Features }) => (
  <BarMenu name="More for this PR" className="btn sm bare ico" items={() => itemsAt('pr', all(sift, features))} />
);
