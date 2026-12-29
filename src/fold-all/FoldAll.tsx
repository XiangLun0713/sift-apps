import { onceDrawn, type Scroll } from '../app/useScroll';
import { keyLabel } from '../keys';
import type { ChangedFile } from '../model';
import { covered } from '../reading-aids/rows';

type Props = {
  files: ChangedFile[];
  isShut(f: ChangedFile): boolean;
  onAll(paths: string[], shut: boolean): void;
  glideTo: Scroll['glideTo'];
};
/** Folds every file that shows, or opens them all once each of them is folded. */
export function FoldAll({ files, isShut, onAll, glideTo }: Props) {
  // A picture has nothing to open, so it does not count.
  const texts = files.filter((f) => f.patch);
  if (files.length < 2 || !texts.length) return null;
  const shut = !texts.every(isShut);
  return (
    <button
      type="button"
      className="btn sm bare foldall"
      title={`${shut ? 'Fold every file' : 'Open every file'} ${keyLabel('foldAll')}`}
      onClick={(e) => {
        const pane = e.currentTarget.closest<HTMLElement>('#diff');
        const file = pane && fileAt(pane);
        onAll(
          files.map((f) => f.path),
          shut,
        );
        if (file) onceDrawn(() => glideTo(pane, file, covered(pane) / pane.clientHeight));
      }}
    >
      {shut ? 'Collapse all' : 'Expand all'}
    </button>
  );
}

/** The file you are in, which stays at the top. None while what is above the first one still shows. */
function fileAt(pane: HTMLElement) {
  if (pane.scrollTop <= 0) return;
  const edge = pane.getBoundingClientRect().top + covered(pane) + 1;
  return [...pane.querySelectorAll('.f')].findLast((f) => f.getBoundingClientRect().top <= edge);
}

/** For the key and ⌘K. A commit has the button too, and a place that shows alone has none. */
export const pressFoldAll = () => document.querySelector<HTMLElement>('#diff .foldall')?.click();
