import alegreyasans from '../../fonts/alegreyasans-0.woff2';
import alegreyasansTwo from '../../fonts/alegreyasans-1.woff2';
import alegreyasansThree from '../../fonts/alegreyasans-2.woff2';
import grenze from '../../fonts/grenze-0.woff2';
import grenzeTwo from '../../fonts/grenze-1.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const mended: Raw = {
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
    text: [
      { url: alegreyasans, weight: '400' },
      { url: alegreyasansTwo, weight: '500' },
      { url: alegreyasansThree, weight: '700' },
    ],
    claude: [
      { url: grenze, weight: '400', style: 'italic' },
      { url: grenzeTwo, weight: '400' },
      { url: grenzeTwo, weight: '600' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
