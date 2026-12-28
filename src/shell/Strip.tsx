import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { GearIcon } from '../Icons';
import { keyLabel } from '../keys';
import { isPage } from './slots';

/** The foot of the list: who you are, what the features put there, and settings. */
export const Strip = ({ sift: { queue, rows, moves }, features }: { sift: Sift; features: Features }) => (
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
      aria-expanded={isPage(rows.selected)}
      onClick={() => moves.openSettings()}
    >
      <GearIcon />
    </button>
  </footer>
);
