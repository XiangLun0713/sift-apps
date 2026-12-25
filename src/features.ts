import { day } from './day/TimeChoice';
import type { Feature } from './feature';
import { judgement } from './judgement';
import { keyboard } from './keyboard';
import { panels } from './panels/feature';
import { phone } from './phone';
import { questions } from './questions/feature';
import { readingAids } from './reading-aids/feature';

/** One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load. */
export const FEATURES: Feature[] = [day, questions, readingAids, keyboard, judgement, panels, phone];
