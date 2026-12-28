import type { Sift } from '../../src/app/useSift';
import type { Item } from '../../src/market/item';
import { Newer, ToMarket } from '../../src/market/open';
import { cameFrom, setItems } from '../../src/market/store';
import { type Part, pressed } from '../story';
import '../../src/market/market.css';

const sift = { moves: { openPage: () => {} } } as unknown as Pick<Sift, 'moves'>;
const item: Item = {
  kind: 'pets',
  folder: 'kueh',
  name: 'Kueh',
  line: 'A green bear.',
  owner: 'robin',
  icon: { emoji: '🎉' },
  about: 'Green.',
  text: 'now',
};
/** One of yours that came from an older version of the item. */
function OneNewer() {
  if (!localStorage.getItem('sift.market')) {
    cameFrom('pets', { id: '9', name: 'Kueh', text: '' }, { ...item, text: 'before' });
    setItems([item]);
  }
  return <Newer sift={sift} kind="pets" id="9" />;
}

export const MARKET: Part[] = [
  {
    id: 'to-market',
    name: 'Way to the marketplace',
    group: 'Controls',
    use: 'On the page where you keep things of one kind, beside its other buttons.',
    not: 'On a PR, or where something is decided.',
    stories: pressed(() => <ToMarket sift={sift} kind="pets" />),
  },
  {
    id: 'newer',
    name: 'Newer version',
    group: 'Settings',
    use: 'Under something of yours that came from the marketplace. It shows nothing until there is a newer one.',
    not: 'For an update of Sift itself.',
    stories: pressed(() => <OneNewer />),
  },
];
