import inter from '../../fonts/inter-0.woff2';
import jetbrains from '../../fonts/jetbrains-0.woff2';
import newsreader from '../../fonts/newsreader-0.woff2';
import newsreaderTwo from '../../fonts/newsreader-1.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const blackout: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [{ url: jetbrains, weight: '400 800' }],
    text: [{ url: inter, weight: '400 700' }],
    claude: [
      { url: newsreader, weight: '400', style: 'italic' },
      { url: newsreaderTwo, weight: '400 600' },
    ],
    code: [{ url: jetbrains, weight: '400 800' }],
  },
};
