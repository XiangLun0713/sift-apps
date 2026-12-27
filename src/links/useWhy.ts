import { api } from '../api';
import type { Notices } from '../app/useNotices';
import type { PanelState } from '../app/usePanel';
import type { Rows } from '../app/useRows';
import { sheetOf } from '../feature';
import { useSetting } from '../settings';

export const REASONS = [
  'See the comments',
  'Look at a stack',
  'Run a check again',
  'Edit a comment',
  'Something else',
] as const;
type Reason = (typeof REASONS)[number];

/** Going to GitHub. When you turn it on, Sift first asks what for and counts it, which shows what Sift still misses. */
export function useWhy({ pr }: Rows, { setPanel }: PanelState, { say }: Notices) {
  const [asks, setAsks] = useSetting('asksWhy', false);
  const [counts, setCounts] = useSetting<Partial<Record<Reason, number>>>('why', {});
  const go = () => {
    if (pr) api.browse(pr.raw.url).catch(say);
  };
  return {
    asks,
    setAsks,
    counts,
    forget: () => setCounts({}),
    github: () => {
      if (!pr) return;
      if (asks) setPanel(sheetOf('why'));
      else go();
    },
    answer: (reason: Reason) => {
      setCounts((o) => ({ ...o, [reason]: (o[reason] ?? 0) + 1 }));
      setPanel(null);
      go();
    },
  };
}
