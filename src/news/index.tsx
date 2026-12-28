import { feature } from '../feature';
import { Earlier, Newest } from './NewsPage';
import { NOTES } from './notes';
import { RELEASES } from './useNews';
import './news.css';

const [newest, ...earlier] = NOTES;

/** The release notes, and every change under them. A note is in `notes.ts`. Each change is a file of its own: `next/README.md` says how to add one. */
export const news = feature({
  id: 'news',
  pages: () => [
    {
      id: 'news',
      name: "What's new",
      group: 'Experience',
      brief: () => <Newest of={newest!} all={RELEASES} />,
      code: () => earlier.length > 0 && <Earlier all={earlier} />,
    },
  ],
});
