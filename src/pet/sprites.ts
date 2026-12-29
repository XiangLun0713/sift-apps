import type { Built } from './look';
import { Sheet } from './pixels';

const sheet = () => new Sheet();
/** The near one. The other is the same, turned round. */
const EARS: Record<Built['ears'], () => Sheet | null> = {
  cat: () =>
    sheet().rows(6, -3, '.PP.....', 'PPPP....', 'PMMPP...', 'PMMMPP..', 'PMMMMPP.', 'PMMMMPPP', 'PPMMPPPP').lit(),
  round: () => sheet().oval(8, 3, 3.6, 3.6, 'P').oval(8, 3, 1.6, 1.6, 'M').lit(),
  long: () => sheet().oval(11, -2, 2.4, 6.7, 'P').oval(11, -1.5, 1.1, 4.6, 'M').lit(),
  antenna: () => sheet().rows(15, -5, '.MM.', 'MWMM', 'MMMM', '.MM.', '.SS.', '.SS.', '.SS.').lit(),
  floppy: () => null,
  none: () => null,
};
/** These hang over the face. */
const HANGS = () =>
  sheet()
    .rows(3, 4, '...SSS', '..SSSS', '.SSSSS', 'SSSSS.', 'SSSS..', 'SSSS..', 'SSSS..', 'SSSS..', 'SSSS..', '.SS...')
    .lit();
const TAILS: Record<Built['tail'], () => Sheet | null> = {
  curl: () =>
    sheet().rows(1, 14, '.PPP.', 'PP.PP', 'PP..P', 'PP...', 'PPP......', '.PPPP....', '..PPPPPPPP', '...PPPPPPP').lit(),
  fluffy: () =>
    sheet()
      .rows(0, 13, '..MM', '.MMMM', 'MMMMM', 'MPMPPP', 'PPPPPP', 'PPPPPPP', '.PPPPPPPPP', '..PPPPPPPP', '....PPPPPP')
      .lit(),
  long: () => sheet().rows(2, 15, 'PP', 'PPP', '.PPP', '..PPP', '...PPPP', '....PPPPP', '......PPP').lit(),
  stub: () => sheet().oval(9.5, 20.5, 2.6, 2.6, 'P').lit(),
  none: () => null,
};
type Paints = (s: Sheet) => Sheet;
const same: Paints = (s) => s;
const COATS: Record<Built['coat'], { body: Paints; head: Paints }> = {
  plain: { body: same, head: same },
  stripes: {
    body: (s) => s.on(11, 19, 'MMM......MMM', '............', 'MMM......MMM'),
    head: (s) => s.on(12, 3, 'MM..MM..MM', 'MM..MM..MM', '....MM....'),
  },
  patch: {
    body: (s) => s.oval(13, 20.5, 2.2, 2.2, 'M', s.has),
    head: (s) => s.oval(22.5, 9.5, 4.4, 4.6, 'M', s.has),
  },
  belly: {
    body: (s) => s.oval(16.5, 21, 3.6, 3, 'M', s.has),
    head: (s) => s.oval(17.5, 14, 5.2, 2.7, 'M', s.has),
  },
  socks: { body: same, head: same },
};
const EYES: Record<Built['eyes'], () => Sheet> = {
  dot: () => sheet().rows(12, 8, 'WK.......WK', 'KK.......KK', 'KK.......KK', 'KK.......KK'),
  big: () =>
    sheet().rows(
      10,
      7,
      '.WWW......WWW.',
      'WKKKW....WKKKW',
      'WWKKW....WWKKW',
      'WKKKW....WKKKW',
      'WKKKW....WKKKW',
      '.WWW......WWW.',
    ),
  one: () =>
    sheet().rows(14, 5, '..WWWW..', '.WWWWWW.', 'WWKKKKWW', 'WWWKKKWW', 'WWKKKKWW', 'WWKKKKWW', '.WWWWWW.', '..WWWW..'),
  happy: () => sheet().rows(11, 9, '.KK......KK.', 'K..K....K..K'),
  sleepy: () => sheet().rows(11, 9, 'KKKK....KKKK', '.KK......KK.', '.KK......KK.'),
};
/** Its eyes when they are not open. */
const TWO = {
  shut: () => sheet().rows(11, 10, 'K..K....K..K', '.KK......KK.'),
  joy: () => sheet().rows(11, 9, '.KK......KK.', 'K..K....K..K'),
  daze: () => sheet().rows(11, 8, 'K..........K', '.KK......KK.', '...K....K...', '.KK......KK.', 'K..........K'),
};
const ONE = {
  shut: () => sheet().rows(14, 8, 'K......K', '.K....K.', '..KKKK..'),
  joy: () => sheet().rows(14, 8, '..KKKK..', '.K....K.', 'K......K'),
  daze: () => sheet().rows(15, 6, 'K.....', '.KK...', '...KK.', '.KK...', 'K.....'),
};
const WORN: Record<Built['wear'], () => Sheet | null> = {
  none: () => null,
  scarf: () => null,
  glasses: () => {
    const [rim, lens] = ['.KKKKK...KKKKK.', 'K.....K.K.....K'];
    return sheet().rows(9, 6, rim, lens, lens, 'K.....KKK.....K', lens, lens, rim);
  },
  phones: () =>
    sheet()
      .rows(10, 0, '..KKKKKKKKK..', 'KKK.......KKK')
      .rows(6, 2, '..KK.............KK..', '.KK...............KK.', 'KK.................KK', 'K...................K')
      .rows(3, 6, '.RRR', 'RRRR', 'RRRD', 'RRRD', 'RRRD', 'RRRD', '.DDD')
      .rows(26, 6, 'RRR.', 'RRRR', 'RRRD', 'RRRD', 'RRRD', 'RRRD', 'DDD.'),
  hat: () =>
    sheet()
      .rows(12, -7, '...YY...', '..YYYY..', '...YY...', '...CC...', '..CCCC..', '..WWWW..')
      .rows(12, -1, '.CCCCCC.', '.CCCCCC.', '.WWWWWW.', 'CCCCCCCC', 'CCCCCCCC'),
};
const SCARF = () => sheet().rows(10, 17, 'RRRRRRRRRRRRR', 'RRRRRRRRRRRRD', '.RRRDDDDDDDD', '.RRD', '.RRD', '.RRD');

/** What its mouth can do. The same for each pet. */
const MOUTHS = {
  smile: () => sheet().rows(16, 14, 'K..K', '.KK.'),
  ah: () => sheet().rows(15, 14, 'KKKKKK', 'KKTTKK', '.KTTK.'),
  oh: () => sheet().rows(17, 14, 'KK', 'KK'),
};
const drawn = <T extends string>(all: Record<T, () => Sheet>) =>
  (Object.entries(all) as [T, () => Sheet][]).map(([name, draw]) => [name, draw()] as const);

/** All parts of a pet in pixels. */
export function spritesOf(look: Built) {
  const { body, head } = COATS[look.coat];
  const paw = look.coat === 'socks' ? 'M' : 'S';
  const limb = (x: number, y: number, ...rows: string[]) =>
    sheet()
      .rows(x, y, ...rows.map((r) => r.replaceAll('p', paw)))
      .lit();
  const ear = EARS[look.ears]() ?? (look.ears === 'floppy' ? HANGS() : null);
  return {
    tail: TAILS[look.tail](),
    legs: [limb(11, 23, 'pppp', 'pppp'), limb(18, 23, 'pppp', 'pppp')] as const,
    trunk: body(sheet().oval(16.5, 19, 6, 5, 'P').lit()),
    arms: [limb(9, 17, '.pp', 'ppp', 'pp.'), limb(22, 17, 'pp.', 'ppp', '.pp')] as const,
    paw: limb(23, 13, '..ppp', '..pTp', '.pppp', 'pppp.', 'ppp..'),
    neck: look.wear === 'scarf' ? SCARF() : null,
    ears: ear && (look.ears === 'antenna' ? [ear] : [ear, ear.mirrored()]),
    head: head(sheet().oval(16, 10, 11.4, 7.9, 'P').lit()),
    cheeks: sheet().rows(8, 13, 'BBB............BBB', '.BB............BB.'),
    open: EYES[look.eyes](),
    nose: look.eyes === 'one' ? null : sheet().rows(17, 12, 'KK'),
    eyes: drawn(look.eyes === 'one' ? ONE : TWO),
    mouths: drawn(MOUTHS),
    worn: WORN[look.wear](),
  };
}

export const YAWN = sheet().rows(16, 13, '.KK.', 'KKKK', 'KTTK', '.KK.');
export const BUBBLE = sheet().rows(19, 13, '.AA.', 'AWAA', 'AAAA', '.AA.');
/** What floats above it, from the middle of each. */
export const HEART = sheet().rows(-3, -2, '.T.T.', 'TWTTT', 'TTTTT', '.TTT.', '..T..');
export const STAR = sheet().rows(-3, -2, '..Y..', '.YYY.', 'YYYYY', '.YYY.', '.Y.Y.');
