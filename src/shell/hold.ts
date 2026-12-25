import type { Risk } from '../risk';

/** How long to hold before an approval counts, in milliseconds. Until the risk is known, it counts as high. */
export const holdFor = (risk: Risk | null) => ({ low: 0, medium: 700, high: 1500 })[risk ?? 'high'];
