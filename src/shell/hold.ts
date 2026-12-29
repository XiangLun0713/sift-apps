import type { Risk } from '../risk';

/** How long to hold before an approval counts, in milliseconds. Until the risk is known, or while code is not opened, it counts as high. */
export const holdFor = (risk: Risk | null, unopened = false) =>
  ({ low: 0, medium: 700, high: 1500 })[unopened ? 'high' : (risk ?? 'high')];
