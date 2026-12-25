import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { GearIcon } from '../Icons';
import { keyLabel } from '../keys';

/** The foot of the list: who you are, what the features put there, and settings. */
export const Strip = ({ sift: { queue, sheet }, features }: { sift: Sift; features: Features }) => (
  <footer id="strip">
    <span className="who">
      <b>{queue.me}</b>
      <span>This Mac</span>
    </span>
    {features.strip}
    <button
      type="button"
      className="btn bare ico"
      aria-label="Settings"
      data-tip={`Settings ${keyLabel('settings')}`}
      aria-expanded={sheet.panel === 'settings'}
      onClick={() => sheet.setPanel('settings')}
    >
      <GearIcon />
    </button>
  </footer>
);
