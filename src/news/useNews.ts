import { useEffect } from 'react';
import { useSetting } from '../settings';
import { pageOf } from '../shell/slots';
import { releases } from './read' with { type: 'macro' };

export const RELEASES = releases();
const COUNT = RELEASES.reduce((n, r) => n + r.entries.length, 0);

/** Someone new has missed nothing. */
export const startNews = () => localStorage.setItem('sift.news', String(COUNT));

/** Whether an update brought something, until you open the page. A release only renames entries, so counting them is enough. */
export function useNews(selected: string | null) {
  const [seen, setSeen] = useSetting('news', 0);
  const here = selected === pageOf('news', 'news');
  useEffect(() => {
    if (here) setSeen(COUNT);
  }, [here, setSeen]);
  return { fresh: COUNT > seen };
}
