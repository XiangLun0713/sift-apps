import federo from '../../fonts/federo-0.woff2';
import goudy from '../../fonts/goudy-0.woff2';
import goudyTwo from '../../fonts/goudy-1.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import ysabeau from '../../fonts/ysabeau-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const clockwork: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [{ url: federo, weight: '400' }],
    text: [{ url: ysabeau, weight: '200 700' }],
    claude: [
      { url: goudy, weight: '400', style: 'italic' },
      { url: goudyTwo, weight: '400' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
