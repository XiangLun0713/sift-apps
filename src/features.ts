import type { Feature } from './feature';
import { links } from './links/feature';

/** One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load. */
export const FEATURES: Feature[] = [links];
