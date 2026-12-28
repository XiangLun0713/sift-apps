import { feature } from '../feature';
import { ItemPage } from './ItemPage';
import { MarketPage } from './MarketPage';
import { PAGE } from './open';
import { type MarketState, useMarket } from './useMarket';
import './market.css';

/** What others made for Sift: a folder in its repository, which a maintainer keeps. */
export const market = feature<MarketState>({
  id: 'market',
  use: useMarket,
  actions: ({ moves }) => [
    {
      name: 'Browse the marketplace',
      group: 'act',
      also: 'plugins layouts looks themes pets others add share',
      run: () => moves.openPage(PAGE),
    },
  ],
  pages: (_, own) => [
    {
      id: 'market',
      name: 'Marketplace',
      group: 'Connections',
      at: 4,
      brief: () => <MarketPage own={own} />,
      code: () => <ItemPage own={own} />,
    },
  ],
});
