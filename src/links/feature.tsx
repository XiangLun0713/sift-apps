import { feature } from '../feature';
import { LinksPage, WhyCounts } from './LinksPage';
import { Picks } from './Picks';
import { Several } from './Several';
import { useLanding } from './useLanding';
import { usePile } from './usePile';
import { REASONS } from './useWhy';
import './links.css';

/** Links in: landing on the place a link points at, and the PRs that came in together. */
export const links = feature({
  id: 'links',
  use: (sift) => {
    useLanding(sift);
    return usePile(sift);
  },
  strip: (_, { pile, show }) =>
    pile.length > 0 && (
      <button type="button" className="btn sm bare" data-tip="Links to open" onClick={show}>
        {pile.length} {pile.length === 1 ? 'link' : 'links'}
      </button>
    ),
  actions: (_, { pile, show }) => [
    pile.length > 0 && { name: 'Links to open', group: 'go', note: `${pile.length}`, also: 'tabs pile', run: show },
  ],
  pages: (sift) => [
    {
      id: 'page',
      name: 'Links',
      group: 'Extras',
      about: 'Open links to PRs in Sift',
      at: 4,
      finds: [
        ['Open PR links from other apps here', 'default browser'],
        ['Ask what for before opening GitHub', 'count reasons'],
      ],
      brief: () => <LinksPage sift={sift} />,
      code: () => <WhyCounts why={sift.why} />,
    },
  ],
  Sheet: Several,
});

/** Links out: what you need GitHub for. */
export const why = feature({
  id: 'why',
  Sheet: ({ sift, onClose }) => (
    <Picks
      label="What for"
      title="What do you need on GitHub?"
      picks={REASONS.map((r) => ({ id: r, name: r, run: () => sift.why.answer(r) }))}
      onClose={onClose}
    />
  ),
});
