import { feature } from '../feature';
import { pageOf } from '../shell/slots';
import { Earlier, Newest } from './NewsPage';
import { NOTES } from './notes';
import { RELEASES } from './useNews';
import './news.css';

const [newest, ...earlier] = NOTES;

/** The release notes, and every change under them. A note is in `notes.ts`. Each change is a file of its own: `next/README.md` says how to add one. */
export const news = feature({
  id: 'news',
  // The dot for this is on the button for the settings, which may not be on screen.
  actions: ({ news: { fresh }, pins, moves }) => [
    !!fresh &&
      !pins.has('settings') && {
        name: "See what's new in Sift",
        group: 'go',
        often: true,
        run: () => moves.openPage(pageOf('news', 'news')),
      },
  ],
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
