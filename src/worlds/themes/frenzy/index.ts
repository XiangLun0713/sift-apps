import literata from '../../fonts/literata-0.woff2';
import literataTwo from '../../fonts/literata-1.woff2';
import rozha from '../../fonts/rozha-0.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import splinesans from '../../fonts/splinesans-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const frenzy: Raw = {
  ...world,
  things,
  scene,
  picture: null,
  fonts: {
    title: [{ url: rozha, weight: '400' }],
    text: [{ url: splinesans, weight: '400 700' }],
    claude: [
      { url: literata, weight: '400', style: 'italic' },
      { url: literataTwo, weight: '400 600' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
