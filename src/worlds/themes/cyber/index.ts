import anybody from '../../fonts/anybody-0.woff2';
import instrument from '../../fonts/instrument-0.woff2';
import martian from '../../fonts/martian-0.woff2';
import newsreader from '../../fonts/newsreader-0.woff2';
import newsreaderTwo from '../../fonts/newsreader-1.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const cyber: Raw = {
  ...world,
  things,
  scene,
  picture: null,
  fonts: {
    title: [{ url: anybody, weight: '400 900', stretch: '50% 150%' }],
    text: [{ url: instrument, weight: '400 700' }],
    claude: [
      { url: newsreader, weight: '400', style: 'italic' },
      { url: newsreaderTwo, weight: '400 600' },
    ],
    code: [{ url: martian, weight: '400 600', stretch: '75% 112.5%' }],
  },
};
