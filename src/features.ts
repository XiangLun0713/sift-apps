import { day } from './day/TimeChoice';
import type { Feature } from './feature';
import { judgement } from './judgement';
import { keyboard } from './keyboard';
import { links } from './links/feature';
import { panels } from './panels/feature';
import { phone } from './phone';
import { plugins } from './plugins';
import { questions } from './questions/feature';
import { readingAids } from './reading-aids/feature';
import { stack } from './stack';

/**
 * One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load.
 * The stack comes before the other sections. Reading aids are last: their sections come with the files, and then push nothing down.
 */
export const FEATURES: Feature[] = [
  day,
  stack,
  questions,
  keyboard,
  judgement,
  links,
  panels,
  phone,
  plugins,
  readingAids,
];
