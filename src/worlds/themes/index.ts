import type { Raw } from '../store';
import { below } from './below';
import { blackink } from './blackink';
import { blackout } from './blackout';
import { brutal } from './brutal';
import { clockwork } from './clockwork';
import { coldmoon } from './coldmoon';
import { cyber } from './cyber';
import { deadroot } from './deadroot';
import { dune } from './dune';
import { fall } from './fall';
import { fieldhunt } from './fieldhunt';
import { frenzy } from './frenzy';
import { golden } from './golden';
import { mended } from './mended';
import { stillblade } from './stillblade';
import { stone } from './stone';
import { tangle } from './tangle';
import { whitesand } from './whitesand';
import { yellowflame } from './yellowflame';

/** The themes that move, in the order they are shown. */
export const THEMES: Record<string, Raw> = {
  golden,
  below,
  blackink,
  blackout,
  brutal,
  clockwork,
  coldmoon,
  cyber,
  deadroot,
  dune,
  fall,
  fieldhunt,
  frenzy,
  mended,
  stillblade,
  stone,
  tangle,
  whitesand,
  yellowflame,
};
