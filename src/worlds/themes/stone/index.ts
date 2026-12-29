import fragment from '../../fonts/fragment-0.woff2';
import hanken from '../../fonts/hanken-0.woff2';
import literata from '../../fonts/literata-0.woff2';
import literataTwo from '../../fonts/literata-1.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const stone: Raw = {
  ...world,
  things,
  scene,
  picture: null,
  fonts: {
    title: [{ url: hanken, weight: '400 700' }],
    text: [{ url: hanken, weight: '400 700' }],
    claude: [
      { url: literata, weight: '400', style: 'italic' },
      { url: literataTwo, weight: '400 600' },
    ],
    code: [{ url: fragment, weight: '400' }],
  },
};
