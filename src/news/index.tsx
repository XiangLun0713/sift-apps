import { feature } from '../feature';
import { pageOf } from '../shell/slots';
import { newsPage } from './NewsPage';
import './news.css';
import './told/told.css';
import './told/parts.css';

/** The release notes, and every change of each. A note is in `told/`. Each change is a file of its own: `next/README.md` says how to add one. */
export const news = feature({
  id: 'news',
  // The dot for this is on the button for the settings, which may not be on screen.
  actions: ({ news: { fresh }, calm, moves }) => [
    !!fresh &&
      !calm.has('settings') && {
        name: "See what's new in Sift",
        group: 'go',
        often: true,
        run: () => moves.openPage(pageOf('news', 'news')),
      },
  ],
  pages: (sift) => [
    {
      id: 'news',
      name: "What's new",
      group: 'Extras',
      at: 9,
      about: 'What each version brought',
      ...newsPage(sift),
    },
  ],
});
