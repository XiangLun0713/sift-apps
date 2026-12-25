import { feature } from '../feature';
import { Several } from './Several';
import { useLanding } from './useLanding';
import { usePaste } from './usePaste';

/** Links in: landing on the place a link points at, and pasting one anywhere. */
export const links = feature({
  id: 'links',
  use: (sift) => {
    useLanding(sift);
    return usePaste(sift);
  },
  Sheet: Several,
});
