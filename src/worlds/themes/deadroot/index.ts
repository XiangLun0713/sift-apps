import grenze from '../../fonts/grenze-0.woff2';
import grenzeTwo from '../../fonts/grenze-1.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import ysabeau from '../../fonts/ysabeau-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const deadroot: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [
      { url: grenze, weight: '400', style: 'italic' },
      { url: grenzeTwo, weight: '400' },
      { url: grenzeTwo, weight: '600' },
    ],
    text: [{ url: ysabeau, weight: '200 700' }],
    claude: [
      { url: grenze, weight: '400', style: 'italic' },
      { url: grenzeTwo, weight: '400' },
      { url: grenzeTwo, weight: '600' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
