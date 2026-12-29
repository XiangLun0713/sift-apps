import geistmono from '../../fonts/geistmono-0.woff2';
import newsreader from '../../fonts/newsreader-0.woff2';
import newsreaderTwo from '../../fonts/newsreader-1.woff2';
import wix from '../../fonts/wix-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const whitesand: Raw = {
  ...world,
  things,
  scene,
  picture: null,
  fonts: {
    title: [{ url: wix, weight: '400 800' }],
    text: [{ url: wix, weight: '400 800' }],
    claude: [
      { url: newsreader, weight: '400', style: 'italic' },
      { url: newsreaderTwo, weight: '400 600' },
    ],
    code: [{ url: geistmono, weight: '400 600' }],
  },
};
