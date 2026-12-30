import { flushSync } from 'react-dom';
import { firstInView } from '../reading-aids/rows';

/** Lets something new into the diff while the code you are looking at stays where it is. */
export function inPlace(pane: HTMLElement | null, change: () => void) {
  const row = pane && firstInView(pane);
  const top = row?.getBoundingClientRect().top ?? 0;
  flushSync(change);
  if (row?.isConnected) pane!.scrollTop += row.getBoundingClientRect().top - top;
}
