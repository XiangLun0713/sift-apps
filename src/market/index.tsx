import { feature } from '../feature';
import { ItemPage } from './ItemPage';
import { MarketPage } from './MarketPage';
import { PAGE } from './open';
import { SendPage } from './SendPage';
import { type MarketState, useMarket } from './useMarket';
import { type SendState, useSend } from './useSend';
import './market.css';

/** What others made for Sift: a folder in its repository, which a maintainer keeps. */
export const market = feature<MarketState & { sending: SendState }>({
  id: 'market',
  use: (sift) => ({ ...useMarket(sift), sending: useSend(sift) }),
  actions: ({ moves }) => [
    {
      name: 'Browse the marketplace',
      group: 'act',
      also: 'plugins layouts looks themes pets workspaces others add share',
      run: () => moves.openPage(PAGE),
    },
  ],
  pages: (_, own) => [
    {
      id: 'market',
      name: 'Marketplace',
      group: 'Extras',
      about: 'Plugins, layouts and pets by others',
      at: 7,
      empty: !own.picked && !own.sending.open,
      brief: () => <MarketPage own={own} sending={own.sending} />,
      code: () => (own.sending.open ? <SendPage own={own.sending} /> : <ItemPage own={own} />),
    },
  ],
});
