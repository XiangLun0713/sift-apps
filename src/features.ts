import { after } from './after';
import { allowed } from './allowed';
import { betas } from './betas';
import { book } from './book';
import { clash } from './clash';
import { criticalCode } from './critical';
import { day } from './day/fit';
import { doors } from './doors';
import type { Feature } from './feature';
import { foldAll } from './fold-all';
import { help } from './help';
import { here } from './here';
import { judgement } from './judgement';
import { keyboard } from './keyboard';
import { links, why } from './links/feature';
import { lit } from './lit';
import { codeMap } from './map';
import { market } from './market';
import { menus } from './menus';
import { news } from './news';
import { open } from './open';
import { own } from './own';
import { nudging } from './own/NudgeSheet';
import { pages } from './pages';
import { panels } from './panels/feature';
import { pet } from './pet';
import { places } from './places';
import { plans } from './plans';
import { plugins } from './plugins';
import { pointed } from './pointed';
import { practice, pretend } from './practice';
import { puzzle } from './puzzle';
import { questions } from './questions/feature';
import { readingAids } from './reading-aids/feature';
import { report } from './report';
import { service } from './service';
import { spaces } from './spaces';
import { stack } from './stack';
// By its file, because on a Mac `./start` is also `Start.tsx`.
import { start } from './start/index';
import { terminal } from './terminal';
import { themes } from './themes';
import { update } from './update';
import { worlds } from './worlds';

/**
 * One line for each feature. A feature itself imports from `feature.ts`, never from here, or neither could load.
 * The stack comes before the other sections. Reading aids, your own service and the lines you pointed at are last:
 * their sections come with the files and the comments, and then push nothing down.
 */
export const FEATURES: Feature[] = [
  day,
  after,
  stack,
  clash,
  own,
  nudging,
  open,
  plans,
  questions,
  keyboard,
  judgement,
  terminal,
  links,
  why,
  panels,
  pet,
  puzzle,
  plugins,
  market,
  spaces,
  doors,
  allowed,
  places,
  start,
  pages,
  betas,
  themes,
  worlds,
  news,
  help,
  practice,
  pretend,
  lit,
  report,
  book,
  update,
  criticalCode,
  codeMap,
  foldAll,
  readingAids,
  service,
  here,
  pointed,
  menus,
];
