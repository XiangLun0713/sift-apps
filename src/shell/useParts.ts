import type { Notices } from '../app/useNotices';
import { canTurnOff } from '../panels/parts';
import { SECTIONS } from '../panels/places';
import { useSetting } from '../settings';
import { listOf, type Lists, type PluginList, toLists, withList, withoutPlugin, type Works, worksIn } from './lists';

const put = (all: string[], id: string, to: boolean) => [...all.filter((x) => x !== id), ...(to ? [id] : [])];

export type Parts = ReturnType<typeof useParts>;
/** What is on, in which order and where: all that you decide about the parts of Sift and the plugins, in one place. */
export function useParts() {
  /** The sections in the order you gave them. Empty until you move one. */
  const [order, setOrder] = useSetting<string[]>('order', []);
  /** The plugins you turned on. */
  const [on, setOn] = useSetting<string[]>('plugins', []);
  /** The parts of Sift you turned off. */
  const [off, setOff] = useSetting<string[]>('off', []);
  /** The repositories a plugin works in. One that is not here works in all of them. */
  const [only, setOnly] = useSetting<Record<string, string[]>>('only', {});
  /** The repositories that have a list of plugins of their own. */
  const [rawLists, setLists] = useSetting<unknown>('repo-plugins', {});
  const lists = toLists(rawLists);
  const changeLists = (by: (old: Lists) => Lists) => setLists((old: unknown) => by(toLists(old)));
  const works = (id: string): Works => ({
    usual: on.includes(id),
    only: only[id],
    repos: Object.fromEntries(Object.entries(lists).map(([repo, l]) => [repo, l.on.includes(id)])),
  });
  /** What a repository without its own list has now, which is where its own one starts. */
  const startOf = (repo: string): PluginList => ({ on: on.filter((id) => worksIn(works(id), repo)), order });
  /** Changes the list of one repository. The first change gives it one. */
  const edit = (repo: string, by: (l: PluginList) => PluginList) =>
    changeLists((old) => withList(old, repo, by(listOf(old, repo) ?? startOf(repo))));
  return {
    lists,
    works,
    /** The list that counts in this repository, and what changes it. Without one, the list for all of them. */
    at: (repo: string | null) => {
      const own = listOf(lists, repo);
      return {
        own: !!own,
        order: own?.order ?? order,
        isOn: (id: string) => (repo === null ? on.includes(id) : worksIn(works(id), repo)),
        turn: (id: string, to: boolean) =>
          repo === null ? setOn((o) => put(o, id, to)) : edit(repo, (l) => ({ ...l, on: put(l.on, id, to) })),
        /** Moves something in this list alone, so the first move in a repository gives it one. */
        setOrder: (next: string[]) => (repo === null ? setOrder(next) : edit(repo, (l) => ({ ...l, order: next }))),
        /** The same from inside a PR: a repository that follows the list for all changes that one. */
        sort: (next: string[]) => (repo !== null && own ? edit(repo, (l) => ({ ...l, order: next })) : setOrder(next)),
        /** Gives it that list, or none, and then it follows the one for all again. */
        put: (list: PluginList | null) => repo !== null && changeLists((old) => withList(old, repo, list)),
        list: own,
      };
    },
    /** Off everywhere, and as if you had never said anything about it. */
    forgetPlugin: (id: string) => {
      setOn((o) => put(o, id, false));
      changeLists((old) => withoutPlugin(old, (x) => x !== id));
      setOnly(({ [id]: _, ...rest }) => rest);
    },
    isOff: (id: string) => canTurnOff(id) && off.includes(id),
    turnPart: (id: string, to: boolean) => setOff((o) => put(o, id, !to)),
    only,
    setOnly: (id: string, repos: string[] | undefined) =>
      setOnly(({ [id]: _, ...rest }) => (repos ? { ...rest, [id]: repos } : rest)),
  };
}

/** Whether you can go to this part. For one that you turned off it says so, and offers to turn it on. */
export function isThere({ isOff, turnPart }: Parts, { suggest }: Pick<Notices, 'suggest'>, id: string) {
  if (!isOff(id)) return true;
  suggest(`You turned off “${SECTIONS[id]}”`, { name: 'Turn it on', run: () => turnPart(id, true) });
  return false;
}
