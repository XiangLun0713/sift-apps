import './several.css';
import type { Side } from '../talk';

/** Lines of one file of the diff, on one side. */
type Picked = { file: HTMLElement; side: Side; from: number; to: number };
const cellOf = (e: Element | null | undefined) => e?.closest<HTMLElement>('i[data-line]') ?? null;
const numberOf = (e: HTMLElement) => Number(e.dataset.line);

/** The number beside a place in the text of a line. */
function numberBy(node: Node | null): HTMLElement | null {
  const e = node instanceof Element ? node : node?.parentElement;
  const row = e?.closest('.l2');
  if (!row) return null;
  const at = [...row.children].findIndex((c) => c.contains(e!));
  return cellOf(row.children[at < 2 ? 0 : 2]) ?? cellOf(row.children[at < 2 ? 2 : 0]);
}
/** The lines whose words you have marked with the mouse, if they are lines of one file. */
export function markedLines(): Picked | null {
  const marked = getSelection();
  if (!marked?.rangeCount || marked.isCollapsed) return null;
  const range = marked.getRangeAt(0);
  const file = (range.startContainer.parentElement ?? null)?.closest<HTMLElement>('#diff .f');
  if (!file?.contains(range.endContainer)) return null;
  const parts = [...file.querySelectorAll<HTMLElement>('.mdp')].filter((p) => range.intersectsNode(p));
  if (parts.length) {
    const all = parts.flatMap((p) => p.querySelector<HTMLElement>('[data-side=RIGHT]') ?? []);
    if (!all.length) return null;
    return { file, side: 'RIGHT', from: Number(all[0]!.dataset.from), to: numberOf(all.at(-1)!) };
  }
  const first = numberBy(range.startContainer);
  if (!first) return null;
  const side = first.dataset.side as Side;
  const last = [...file.querySelectorAll<HTMLElement>(`.l2 > i[data-side=${side}]`)].findLast((c) =>
    range.intersectsNode(c.nextElementSibling!),
  );
  // A mark that ends before the first letter of a line does not take that line.
  const all = last && range.endOffset === 0 && last !== first ? numberOf(last) - 1 : last && numberOf(last);
  return { file, side, from: numberOf(first), to: Math.max(numberOf(first), all ?? 0) };
}

const EDGE = 48;
/**
 * Follows the mouse from one number to another, and says which lines it went over. The page is changed by hand here,
 * because a file would otherwise be drawn again at each step.
 */
export function dragLines(start: HTMLElement, code: HTMLElement, done: (to: number) => void) {
  const pane = code.closest<HTMLElement>('.scroll');
  const { side } = start.dataset;
  const from = numberOf(start);
  let to = from;
  let y = 0;
  let frame = 0;
  const clear = () => {
    for (const e of code.querySelectorAll('[data-picked]')) e.removeAttribute('data-picked');
    delete code.dataset.picking;
  };
  const paint = () => {
    clear();
    if (to === from) return;
    code.dataset.picking = '';
    const [a, b] = [Math.min(from, to), Math.max(from, to)];
    for (const c of code.querySelectorAll<HTMLElement>(`.l2 > i[data-side=${side}]`))
      if (numberOf(c) >= a && numberOf(c) <= b) c.dataset.picked = '';
  };
  const over = () => {
    const box = start.getBoundingClientRect();
    // Its middle, because the edge of the panel, which you can drag, lies over the left of it.
    const row = document.elementFromPoint(box.left + box.width / 2, y)?.closest('.l2');
    const cell = row && code.contains(row) ? row.querySelector<HTMLElement>(`:scope > i[data-side=${side}]`) : null;
    if (!cell || numberOf(cell) === to) return;
    to = numberOf(cell);
    paint();
  };
  /** At the edge of the view the code goes on under the mouse. */
  const roll = () => {
    frame = 0;
    if (!pane) return;
    const box = pane.getBoundingClientRect();
    const by = y > box.bottom - EDGE ? 12 : y < box.top + 3 * EDGE ? -12 : 0;
    if (!by || to === from) return;
    pane.scrollTop += by;
    over();
    frame = requestAnimationFrame(roll);
  };
  const move = (e: PointerEvent) => {
    ({ clientY: y } = e);
    over();
    if (to !== from) e.preventDefault();
    frame ||= requestAnimationFrame(roll);
  };
  const stop = (keep: boolean) => {
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', off);
    removeEventListener('keydown', key, true);
    clear();
    if (!keep || to === from) return;
    // The press that ends here is no press on a line.
    const eat = (e: Event) => e.stopPropagation();
    addEventListener('click', eat, true);
    setTimeout(() => {
      removeEventListener('click', eat, true);
      done(to);
    });
  };
  const up = () => stop(true);
  const off = () => stop(false);
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    off();
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', off);
  addEventListener('keydown', key, true);
}
