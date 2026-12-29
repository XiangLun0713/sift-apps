/** One shape of a sign on a field of 16 by 16: filled, or a line of some width. */
export type Shape = { d: string; line?: number; round?: boolean; at?: number[]; faint?: number };
const LINE = /^[Mm][MmLlHhVvCcSsQqTtAaZz\d\s.,+-]{1,4000}$/;
const within = (x: unknown, lo: number, hi: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : undefined;
function shape(x: unknown): Shape | null {
  const s = (typeof x === 'string' ? { d: x } : x) as Record<string, unknown> | null;
  if (!s || typeof s.d !== 'string' || !LINE.test(s.d)) return null;
  const at = s.at;
  const placed = Array.isArray(at) && at.length === 6 && at.every((n) => within(n, -64, 64) === n);
  return {
    d: s.d,
    line: within(s.line, 0.2, 6),
    round: s.round === true,
    at: placed ? (at as number[]) : undefined,
    faint: within(s.faint, 0.2, 1),
  };
}
/** A sign that cannot be read as a whole is left out, and then Sift's own is drawn. */
export const cleanSigns = (raw: Record<string, unknown>): Record<string, Shape[]> =>
  Object.fromEntries(
    Object.entries(raw).flatMap(([name, all]) => {
      const shapes = Array.isArray(all) && all.length < 13 ? all.map(shape) : [null];
      return shapes.every((s) => s !== null) ? [[name, shapes as Shape[]]] : [];
    }),
  );
