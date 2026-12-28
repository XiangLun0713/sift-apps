type Rect = { left: number; top: number; right: number; bottom: number };
/** Anything Sift lays over a panel is larger than this. */
const STEP = 32;

/** From edge to edge, so that also a thin overlap is met. */
export const steps = (from: number, to: number) => {
  const n = Math.max(1, Math.ceil((to - from) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};
export const meet = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** A tip is no element of its own, and the pointer goes through it. So its place is worked out. */
function tip(): Rect | null {
  const e = [...document.querySelectorAll('[data-tip]:hover, [data-tip]:focus-visible')].at(-1);
  if (!e) return null;
  const at = e.getBoundingClientRect();
  const { top, right, width, height } = getComputedStyle(e, '::after');
  const [t, r, w, h] = [top, right, width, height].map(Number.parseFloat) as [number, number, number, number];
  if ([t, r, w, h].some(Number.isNaN)) return at;
  return { left: at.right - r - w, right: at.right - r, top: at.top + t, bottom: at.top + t + h };
}

/**
 * Whether something of Sift stands over this box. The terminal is another page on top of this one, so it would hide
 * whatever that is. Nothing has to say so itself: a new sheet, menu or animal is met here like the ones before it.
 */
export function isCovered(box: Element): boolean {
  // While you drag a panel or the pet, the places where it can go are drawn over all of them.
  if (document.querySelector('body.dragging, .petdrop')) return true;
  const { left, top, right, bottom } = box.getBoundingClientRect();
  const over = tip();
  if (over && meet(over, { left, top, right, bottom })) return true;
  return steps(top + 1, bottom - 1).some((y) =>
    steps(left + 1, right - 1).some((x) => !box.contains(document.elementFromPoint(x, y))),
  );
}
