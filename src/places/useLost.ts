import { useEffect, useEffectEvent } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import { isLost, PLACES_PAGE } from './places';
import { seen } from './seen';

/** A hand-over that did not start. When Sift does not know your copy, that is one press away. */
export function useLost({ config, own: { unopened }, notices, moves }: Sift) {
  const tell = useEffectEvent(async ({ repo, why: said }: NonNullable<typeof unopened>) => {
    const why = seen(said);
    const copies = await api.copies().catch(() => null);
    if (copies && isLost(config, copies, repo))
      notices.suggest(why, { name: 'Say where it is', run: () => moves.openPage(PLACES_PAGE, repo) });
    else notices.setProblem(why);
  });
  useEffect(() => {
    if (unopened) void tell(unopened);
  }, [unopened]);
}
