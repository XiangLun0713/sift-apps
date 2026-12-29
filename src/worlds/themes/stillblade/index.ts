import kaisei from '../../fonts/kaisei-0.woff2';
import kaiseiTwo from '../../fonts/kaisei-1.woff2';
import klee from '../../fonts/klee-0.woff2';
import kleeTwo from '../../fonts/klee-1.woff2';
import mplus from '../../fonts/mplus-0.woff2';
import murecho from '../../fonts/murecho-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const stillblade: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [
      { url: kaisei, weight: '400' },
      { url: kaiseiTwo, weight: '700' },
    ],
    text: [{ url: murecho, weight: '400 700' }],
    claude: [
      { url: klee, weight: '400' },
      { url: kleeTwo, weight: '600' },
    ],
    code: [{ url: mplus, weight: '400 600' }],
  },
};
