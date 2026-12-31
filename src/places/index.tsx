import { feature } from '../feature';
import { ID, WHERE } from './places';
import { PlacesPage } from './PlacesPage';
import { useLost } from './useLost';

/** Where your own copies of the repositories are on this Mac. */
export const places = feature({
  id: ID,
  use: useLost,
  pages: (sift) => [
    {
      id: 'folders',
      name: 'Your projects',
      finds: [[WHERE, 'folder checkouts clone copy code path terminal project']],
      brief: (tools) => <PlacesPage sift={sift} {...tools} />,
    },
  ],
});
