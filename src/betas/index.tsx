import { useState } from 'react';
import { feature } from '../feature';
import { About } from './About';
import './betas.css';
import { Betas } from './Betas';

/** One page for every switch of something that is still being tried, whichever feature it belongs to. */
export const betas = feature({
  id: 'betas',
  use: () => useState(''),
  pages: (sift, [picked, pick], all) => {
    const under = sift.layout.form === 'one';
    // Beside the settings something always shows. Under them it opens only when you ask.
    const at = all.find((b) => b.name === picked) ?? (under ? undefined : all[0]);
    return [
      {
        id: 'all',
        name: 'Beta features',
        group: 'For your reviews',
        at: 8,
        finds: all.map(({ name, also }) => [name, `beta flag trial ${also}`]),
        brief: () => (
          <Betas
            sift={sift}
            all={all}
            picked={at?.name}
            onPick={(name) => pick(under && name === picked ? '' : name)}
          />
        ),
        ...(!under && at && { code: () => <About key={at.name} of={at} /> }),
      },
    ];
  },
});
