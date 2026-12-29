import gupter from '../../fonts/gupter-0.woff2';
import gupterTwo from '../../fonts/gupter-1.woff2';
import sofiasemi from '../../fonts/sofiasemi-0.woff2';
import tulpen from '../../fonts/tulpen-0.woff2';
import victor from '../../fonts/victor-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const fall: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [{ url: tulpen, weight: '400' }],
    text: [{ url: sofiasemi, weight: '400 700' }],
    claude: [
      { url: gupter, weight: '400' },
      { url: gupterTwo, weight: '700' },
    ],
    code: [{ url: victor, weight: '400 600' }],
  },
};
