import { feature } from '../feature';
import { Betas } from './Betas';

/** One page for every switch of something that is still being tried, whichever feature it belongs to. */
export const betas = feature({
  id: 'betas',
  pages: (sift, _, all) => [
    {
      id: 'all',
      name: 'Beta features',
      group: 'For your reviews',
      at: 8,
      finds: all.map(({ name, also }) => [name, `beta flag trial ${also}`]),
      brief: () => <Betas sift={sift} all={all} />,
    },
  ],
});
