import { useEffect, useMemo, useState } from 'react';
import { api, type Clash } from '../api';
import type { Notices } from '../app/useNotices';
import type { QueueState } from '../app/useQueue';
import { keep } from '../same';
import { clashesOf } from './order';

export type Clashes = ReturnType<typeof useClashes>;
/** Which open PRs cannot both be merged as they are. */
export function useClashes({ checked, items, mine }: QueueState, { say }: Notices) {
  const [all, setAll] = useState<Clash[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api.clashes().then((next) => {
      setAll((old) => keep(old, next));
      setLoaded(true);
    }, say);
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- every news from GitHub can bring a new pair
  }, [checked, say]);
  const prs = useMemo(() => [...items, ...mine].flatMap((i) => i.prs), [items, mine]);
  return { loaded, of: (key: string) => clashesOf(key, all, prs) };
}
