import { feature } from '../feature';
import { pressFoldAll } from './FoldAll';

/** The key and the action that fold every file, or open them all. */
export const foldAll = feature({
  id: 'fold-all',
  keys: () => ({ foldAll: pressFoldAll }),
  actions: ({ rows, layout }) => [
    (rows.pr?.files?.length ?? 0) > 1 &&
      !layout.hidesCode && {
        name: 'Collapse or expand all files',
        group: 'act',
        again: true,
        key: 'foldAll',
        also: 'fold unfold close open every file',
        run: pressFoldAll,
      },
  ],
});
