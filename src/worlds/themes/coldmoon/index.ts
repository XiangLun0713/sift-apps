import spectral from '../../fonts/spectral-0.woff2';
import spectralTwo from '../../fonts/spectral-1.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import ysabeau from '../../fonts/ysabeau-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const coldmoon: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [{ url: ysabeau, weight: '200 700' }],
    text: [{ url: ysabeau, weight: '200 700' }],
    claude: [
      { url: spectral, weight: '400', style: 'italic' },
      { url: spectralTwo, weight: '400' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
