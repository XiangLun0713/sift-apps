import type { Section } from '../shell/slots';

/** The section with the log of a check. It goes under the code for as long as you have a log open. */
export const LOG = 'panels/log';
export const STACK = 'panels/stack';
export const COMMENTS = 'panels/comments';

/** Your order, with each section you have never moved behind the one it follows by default. */
export function lineUp(ids: string[], order: string[]): string[] {
  const all = [...order];
  ids.forEach((id, i) => {
    if (!all.includes(id)) all.splice(i ? all.indexOf(ids[i - 1]!) + 1 : 0, 0, id);
  });
  return all;
}

/** Keeps the place of the sections this PR does not have. */
export function moveBeside(order: string[], id: string, to: string, below: boolean): string[] {
  const rest = order.filter((x) => x !== id);
  rest.splice(rest.indexOf(to) + (below ? 1 : 0), 0, id);
  return rest;
}

type Where = { order: string[]; under: string | null; side: string | null; log: boolean };
/** Which section stands where. Each one stands in one place only, and the one a layout puts at the side stays there. */
export function placesOf(sections: Section[], { order, under, side, log }: Where) {
  const rest = sections.filter((s) => s.id !== side);
  const find = (id: string | null) => rest.find((s) => s.id === id);
  const below = (log && find(LOG)) || [find(under)].find((s) => s && !s.idle);
  const brief = lineUp(
    sections.map((s) => s.id),
    order,
  ).flatMap((id) => rest.filter((s) => s.id === id && s !== below));
  return { brief, under: below };
}
