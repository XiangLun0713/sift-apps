import alegreya from '../../fonts/alegreya-0.woff2';
import alegreyaTwo from '../../fonts/alegreya-1.woff2';
import alegreyasans from '../../fonts/alegreyasans-0.woff2';
import alegreyasansTwo from '../../fonts/alegreyasans-1.woff2';
import alegreyasansThree from '../../fonts/alegreyasans-2.woff2';
import londrina from '../../fonts/londrina-0.woff2';
import londrinaTwo from '../../fonts/londrina-1.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const fieldhunt: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [
      { url: londrina, weight: '400' },
      { url: londrinaTwo, weight: '900' },
    ],
    text: [
      { url: alegreyasans, weight: '400' },
      { url: alegreyasansTwo, weight: '500' },
      { url: alegreyasansThree, weight: '700' },
    ],
    claude: [
      { url: alegreya, weight: '400 700', style: 'italic' },
      { url: alegreyaTwo, weight: '400 700' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
