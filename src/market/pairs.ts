import type { Raw } from './item';

/** The folder of what makes a theme move. It is no kind of its own. */
export const MOVING = 'moving';
/** What Sift 1.3 needs to hear there, where the still one is a second item. */
const SECOND = /^- .* is there as a look too, which stands still\.\n?/m;

/**
 * Each theme once. Every Sift that is installed reads the folder on `main`, and up to 1.3 the still colours and what
 * moves were two items. So they stay two folders, and here the second goes into the first.
 */
export function oneEach(raws: Raw[]): Raw[] {
  const still = new Map(raws.filter((r) => r.kind === 'themes').map((r) => [r.folder, r.files]));
  const moving = raws.filter((r) => r.kind === MOVING);
  const both = new Set(moving.map((r) => r.folder));
  return [
    ...raws.filter((r) => r.kind !== MOVING && !(r.kind === 'themes' && both.has(r.folder))),
    ...moving.map(({ folder, files }) => {
      const { 'code.txt': _, 'item.json': __, ...rest } = still.get(folder) ?? {};
      const goes = (files['about.md'] ?? '').replace(SECOND, '');
      const list = goes.slice(Math.max(0, goes.search(/^- /m)));
      const about =
        rest['about.md'] && list
          ? `${rest['about.md'].trimEnd()}\n\nTurn on its animation in Appearance, and it goes further:\n\n${list}`
          : goes;
      return { kind: 'themes', folder, files: { ...files, ...rest, 'about.md': about } };
    }),
  ];
}
