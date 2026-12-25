import { day } from './day/TimeChoice';
import type { Feature } from './feature';
import { keyboard } from './keyboard';
import { readingAids } from './reading-aids/feature';

/** One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load. */
export const FEATURES: Feature[] = [day, readingAids, keyboard];
