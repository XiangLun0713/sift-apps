import './calm.css';
import { read, useSetting } from '../settings';
import type { Shell } from '../shell/useShell';
import { type ToolId, TOOLS } from './tools';

const TOLD = 'shows-less';
/** Someone new never saw more than this, so there is nothing to tell. */
export const startCalm = () => localStorage.setItem(`sift.${TOLD}`, 'true');

export type CalmState = ReturnType<typeof useCalm>;
/** How much is on screen: only what you need now, or everything. One switch, and only you turn it. */
export function useCalm({ facts }: Shell, running: boolean) {
  const [beta, setBeta] = useSetting('new-page', false);
  /** On that page the summary and the question stand beside the code, and not the summary above it. */
  const [side, setSide] = useSetting('page-beside', false);
  /** The focus mode of the beta, which has a dark window and only this PR. */
  const focused = beta && running;
  // All tools pinned is what it was called before.
  const [saved, save] = useSetting('everything', read<unknown>('pins', null) === 'all');
  // That focus mode is always calm, and leaves the switch as you had it.
  const all = saved && !focused;
  const [told, setTold] = useSetting(TOLD, false);
  const showAll = (on: boolean) => {
    setTold(true);
    save(on);
  };
  return {
    /** A PR is one page on the calm screen, and focus mode lights one place at a time. A beta, off at first. */
    beta,
    setBeta,
    beside: beta && side,
    /** It is a way to lay out that page, so it brings the page along. */
    setBeside: (on: boolean) => {
      if (on) setBeta(true);
      setSide(on);
    },
    focused,
    all,
    /** Whether this one is on screen now. */
    has: (id: ToolId) =>
      // Without the list beside it, focus mode has its button in the title bar.
      all || TOOLS[id] === 'always' || (beta && id === 'focus') || (facts && TOOLS[id] === 'facts'),
    showAll,
    /** The one line for people who knew Sift with everything on screen. */
    tells: !told && !all && !focused,
    tellNoMore: () => setTold(true),
  };
}
