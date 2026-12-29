import castoro from '../../fonts/castoro-0.woff2';
import castoroTwo from '../../fonts/castoro-1.woff2';
import castorotitle from '../../fonts/castorotitle-0.woff2';
import commissioner from '../../fonts/commissioner-0.woff2';
import redhatmono from '../../fonts/redhatmono-0.woff2';
import type { Raw } from '../../store';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import things from './things.json' with { type: 'json' };
import world from './world.json' with { type: 'json' };

export const golden: Raw = {
  ...world,
  things,
  scene,
  picture,
  fonts: {
    title: [{ url: castorotitle, weight: '400' }],
    text: [{ url: commissioner, weight: '200 700' }],
    claude: [
      { url: castoro, weight: '400', style: 'italic' },
      { url: castoroTwo, weight: '400' },
    ],
    code: [{ url: redhatmono, weight: '400 600' }],
  },
};
