import { feature } from '../feature';
import { copy } from './copy';
import { Menus } from './Menus';

/** The menus of macOS: at the top of the screen, under the pointer, and at Sift's icons. */
export const menus = feature({
  id: 'menus',
  // What a menu copies has to be somewhere else too, for who never opens one.
  actions: (sift) => {
    const { pr } = sift.rows;
    const path = pr && sift.reading.fileHere();
    return [
      pr && { name: 'Copy link', group: 'act', also: 'url address', run: () => copy(sift, pr.raw.url, 'The link') },
      pr && {
        name: 'Copy branch name',
        group: 'act',
        also: 'git checkout',
        run: () => copy(sift, pr.raw.headRefName, 'The branch name'),
      },
      !!path && {
        name: 'Copy the path of the file',
        group: 'act',
        run: () => copy(sift, path, 'The path'),
      },
    ];
  },
  over: (sift, _, seen) => <Menus sift={sift} seen={seen} />,
});
