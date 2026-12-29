import archivo from '../../fonts/archivo-0.woff2';
import chivomono from '../../fonts/chivomono-0.woff2';
import newsreader from '../../fonts/newsreader-0.woff2';
import newsreaderTwo from '../../fonts/newsreader-1.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const brutal: Raw = {
  ...world,
  things,
  scene,
  picture: null,
  fonts: {
    title: [{ url: archivo, weight: '400 900', stretch: '62% 125%' }],
    text: [{ url: archivo, weight: '400 900', stretch: '62% 125%' }],
    claude: [
      { url: newsreader, weight: '400', style: 'italic' },
      { url: newsreaderTwo, weight: '400 600' },
    ],
    code: [{ url: chivomono, weight: '400 600' }],
  },
};
