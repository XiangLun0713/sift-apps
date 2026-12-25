import { day } from './day/TimeChoice';
import type { Feature } from './feature';
import { keyboard } from './keyboard';
import { stack } from './stack';

/** One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load. */
export const FEATURES: Feature[] = [day, keyboard, stack];
