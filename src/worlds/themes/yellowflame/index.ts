import gotisch from '../../fonts/gotisch-0.woff2';
import grenze from '../../fonts/grenze-0.woff2';
import grenzeTwo from '../../fonts/grenze-1.woff2';
import schibsted from '../../fonts/schibsted-0.woff2';
import splinemono from '../../fonts/splinemono-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const yellowflame: Raw = {
  ...world,
  things,
  scene,
  picture: null,
  fonts: {
    title: [{ url: gotisch, weight: '400 800' }],
    text: [{ url: schibsted, weight: '400 700' }],
    claude: [
      { url: grenze, weight: '400', style: 'italic' },
      { url: grenzeTwo, weight: '400' },
      { url: grenzeTwo, weight: '600' },
    ],
    code: [{ url: splinemono, weight: '400 600' }],
  },
};
