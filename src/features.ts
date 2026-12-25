import { day } from './day/TimeChoice';
import type { Feature } from './feature';
import { judgement } from './judgement';
import { keyboard } from './keyboard';
import { panels } from './panels/feature';
import { phone } from './phone';
import { plugins } from './plugins';
import { questions } from './questions/feature';
import { readingAids } from './reading-aids/feature';

/**
 * One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load.
 * Reading aids are last: their sections come with the files, and then push nothing down.
 */
export const FEATURES: Feature[] = [day, questions, keyboard, judgement, panels, phone, plugins, readingAids];
