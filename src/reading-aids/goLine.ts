import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Rows } from '../app/useRows';
import { onceDrawn, type Scroll } from '../app/useScroll';
import type { Pr } from '../model';
import { closest, type LineAt, lineOf, rowAt, textOf } from './rows';
import type { Trail } from './useTrail';

type With = { pr: Pr; pane: Pane; reading: Reading; trail: Trail; scroll: Scroll };
type Where = { line: LineAt; text?: string; height?: number };
const drawn = () => new Promise<void>(onceDrawn);

async function goLine({ pr, pane, reading, trail, scroll }: With, { line, text = '', height = 0.3 }: Where) {
  const land = (row: HTMLElement) => {
    const at = lineOf(row, line.path);
    if (at) trail.pick(at);
    if (scroll.diff.current) scroll.glideTo(scroll.diff.current, row, height);
  };
  pane.showCode();
  reading.unfold(line.path);
  for (const all of [false, true]) {
    if (all) reading.setWhole(true);
    await drawn();
    const row = rowAt(pr, line);
    if (row && (!text || textOf(row, line.side) === text)) {
      land(row);
      return 'there';
    }
  }
  const row = closest(pr, line, text);
  if (!row) return 'gone';
  land(row);
  return textOf(row, line.side) === text ? 'there' : 'near';
}

export type ToLine = ReturnType<typeof useToLine>;
/**
 * The one way to a line of the diff that is open. It marks the line, also when its file is folded or a shorter diff
 * leaves it out, and says whether that line is there. For a line of a PR that may not be open, there is `goTo`.
 */
export const useToLine =
  ({ pr }: Rows, pane: Pane, reading: Reading, trail: Trail, scroll: Scroll) =>
  async (to: Where) =>
    pr ? goLine({ pr, pane, reading, trail, scroll }, to) : 'gone';
