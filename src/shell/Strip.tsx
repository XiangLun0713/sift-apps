import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { GearIcon } from '../Icons';
import { keyLabel } from '../keys';
import { isPage } from './slots';

/** The foot of the list: who you are, what the features put there, and settings. The calm screen has it in ⋯ over the list. */
export function Strip({ sift: { queue, rows, moves, calm }, features }: { sift: Sift; features: Features }) {
  if (!calm.has('settings') && !features.strip.length) return null;
  return (
    <footer id="strip">
      <span className="who">
        <b>{queue.me}</b>
        <span>This Mac</span>
      </span>
      {features.strip}
      {calm.has('settings') && (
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
      )}
    </footer>
  );
}
