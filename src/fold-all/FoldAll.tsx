import { useRef } from 'react';
import { onceDrawn, type Scroll } from '../app/useScroll';
import { filesIn, heldOf } from '../diff/held';
import { type Place, placeIn } from '../diff/settle';
import { keyLabel } from '../keys';
import type { ChangedFile } from '../model';
import { covered } from '../reading-aids/rows';

type Props = {
  files: ChangedFile[];
  isShut(f: ChangedFile): boolean;
  onAll(paths: string[], shut: boolean): void;
  scroll: Pick<Scroll, 'glideTo' | 'goBack' | 'isGliding'>;
};
/** Where you were as all files were folded: the line at the top, and the file it is in. */
type Left = { place: Place | null; path: string | undefined; onItsWay: boolean };
/** Folds every file that shows, or opens them all once each of them is folded. */
export function FoldAll({ files, isShut, onAll, scroll: { glideTo, goBack, isGliding } }: Props) {
  const left = useRef<Left>(null);
  // A picture has nothing to open, so it does not count.
  const texts = files.filter((f) => f.patch);
  if (files.length < 2 || !texts.length) return null;
  const shut = !texts.every(isShut);
  const flip = (pane: HTMLElement) => {
    const was = left.current;
    const file = shut
      ? fileAt(pane)
      : (was && (was.onItsWay || isGliding(pane) || isWhereLeft(pane, was)) && fileOf(pane, was.path)) ||
        pickedIn(pane);
    // Only the line of that file, because at the end of one the next line is in the file after it.
    const place = shut ? placeIn(pane) : file && was?.path === heldOf(file)?.path ? (was?.place ?? null) : null;
    const now: Left | null = shut ? { place, path: heldOf(file)?.path, onItsWay: !!file } : null;
    left.current = now;
    onAll(
      files.map((f) => f.path),
      shut,
    );
    if (!shut && place) onceDrawn(() => goBack(place));
    else if (file)
      onceDrawn(() => {
        glideTo(pane, file, covered(pane) / pane.clientHeight);
        if (now) now.onItsWay = false;
      });
  };
  return (
    <button
      type="button"
      className="btn sm bare foldall"
      title={`${shut ? 'Fold every file' : 'Open every file'} ${keyLabel('foldAll')}`}
      onClick={(e) => {
        const pane = e.currentTarget.closest<HTMLElement>('#diff');
        if (pane) flip(pane);
      }}
    >
      {shut ? 'Collapse all' : 'Expand all'}
    </button>
  );
}

const fileOf = (pane: HTMLElement, path: string | undefined) => filesIn(pane).find((f) => heldOf(f)?.path === path);
/** The last file that starts above this height. */
const fileAbove = (pane: HTMLElement, y: number) => filesIn(pane).findLast((f) => f.getBoundingClientRect().top <= y);
/** The file you are in, which stays at the top. None while what is above the first one still shows. */
function fileAt(pane: HTMLElement) {
  if (pane.scrollTop <= 0) return;
  return fileAbove(pane, pane.getBoundingClientRect().top + covered(pane) + 1);
}
const endOf = (pane: HTMLElement) => pane.scrollHeight - pane.clientHeight;

/** Whether you have not scrolled the folded files. Too few of them to fill the column can't stand at its top. */
function isWhereLeft(pane: HTMLElement, { path }: Left) {
  const file = fileOf(pane, path);
  if (!file) return false;
  const off = file.getBoundingClientRect().top - pane.getBoundingClientRect().top - Math.max(96, covered(pane));
  const there = Math.min(endOf(pane), Math.max(0, pane.scrollTop + off));
  return Math.abs(pane.scrollTop - there) < 12;
}
/** The file you scrolled the folded ones to. Halfway down it is the one in the middle, so that the end means the last. */
function pickedIn(pane: HTMLElement) {
  if (pane.scrollTop <= 0) return;
  const { top, bottom } = pane.getBoundingClientRect();
  const from = top + covered(pane) + 1;
  return fileAbove(pane, from + (bottom - from) * Math.min(1, pane.scrollTop / endOf(pane)));
}

/** For the key and ⌘K. A commit has the button too, and a place that shows alone has none. */
export const pressFoldAll = () => document.querySelector<HTMLElement>('#diff .foldall')?.click();
