import { feature } from '../feature';
import { Earlier, Newest } from './NewsPage';
import { RELEASES } from './useNews';
import './news.css';

const [newest, ...earlier] = RELEASES;

/** What changed for you, version by version. Each entry is a file of its own: `next/README.md` says how to add one. */
export const news = feature({
  id: 'news',
  pages: () => [
    {
      id: 'news',
      name: "What's new",
      group: 'Experience',
      brief: () => <Newest of={newest} />,
      code: () => earlier.length > 0 && <Earlier all={earlier} />,
    },
  ],
});
