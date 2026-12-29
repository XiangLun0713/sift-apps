import './calm.css';
import { read, useSetting } from '../settings';
import type { Shell } from '../shell/useShell';
import { type ToolId, TOOLS } from './tools';

const TOLD = 'shows-less';
/** Someone new never saw more than this, so there is nothing to tell. */
export const startCalm = () => localStorage.setItem(`sift.${TOLD}`, 'true');

export type CalmState = ReturnType<typeof useCalm>;
/** How much is on screen: only what you need now, or everything. One switch, and only you turn it. */
export function useCalm({ facts }: Shell, focused: boolean) {
  // All tools pinned is what it was called before.
  const [saved, save] = useSetting('everything', read<unknown>('pins', null) === 'all');
  // Focus mode is always calm, and leaves the switch as you had it.
  const all = saved && !focused;
  const [told, setTold] = useSetting(TOLD, false);
  const showAll = (on: boolean) => {
    setTold(true);
    save(on);
  };
  return {
    all,
    /** Whether this one is on screen now. */
    has: (id: ToolId) => all || TOOLS[id] === 'always' || (facts && TOOLS[id] === 'facts'),
    showAll,
    /** The one line for people who knew Sift with everything on screen. */
    tells: !told && !all && !focused,
    tellNoMore: () => setTold(true),
  };
}
