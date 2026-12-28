import type { Part } from '../story';
import { CONTROLS } from './controls';
import { LISTS } from './lists';
import { LOOKS } from './looks';
import { MARKET } from './market';
import { MARKS } from './marks';
import { OVERLAYS } from './overlays';
import { PLUGINS } from './plugins';
import { SETTINGS } from './settings';
import { TOKENS } from './tokens';
import { WRITING } from './writing';

/** Everything in the book, in the order of the names on the left. */
export const PARTS: Part[] = [
  ...TOKENS,
  ...CONTROLS,
  ...SETTINGS,
  ...MARKS,
  ...LISTS,
  ...LOOKS,
  ...PLUGINS,
  ...MARKET,
  ...OVERLAYS,
  ...WRITING,
];
