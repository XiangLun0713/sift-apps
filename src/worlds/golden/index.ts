import type { Raw } from '../store';
import slanted from './castoro-0.woff2';
import claude from './castoro-1.woff2';
import title from './castorotitle-0.woff2';
import text from './commissioner-0.woff2';
import code from './redhatmono-0.woff2';
import scene from './scene.frag' with { type: 'text' };
import picture from './still.webp';
import world from './world.json' with { type: 'json' };

/** The first theme that moves, and for now the only one. */
export const golden: Raw = {
  ...world,
  scene,
  picture,
  fonts: {
    title: [{ url: title, weight: '400' }],
    text: [{ url: text, weight: '200 700' }],
    claude: [
      { url: claude, weight: '400' },
      { url: slanted, weight: '400', style: 'italic' },
    ],
    code: [{ url: code, weight: '400 600' }],
  },
};
