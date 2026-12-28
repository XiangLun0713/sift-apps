import type { Market } from '../src/api';
import { toCode as toLayout } from '../src/panels/code';
import { move, preset, toLine } from '../src/panels/layouts';
import { toCode as toPet } from '../src/pet/code';

type Raw = Market['items'][number];
export const item = (
  kind: string,
  name: string,
  more: Record<string, unknown>,
  files: Record<string, string>,
): Raw => ({
  kind,
  folder: name.toLowerCase().replaceAll(' ', '-'),
  files: {
    'item.json': JSON.stringify({ name, line: `What ${name} does.`, owner: 'robin', icon: '🧮', ...more }),
    'about.md': `# About ${name}\n\nSome words.`,
    ...files,
  },
});
/** A layout with the brief on this side. */
export const layoutCode = (name: string, side: 'right' | 'bottom') =>
  toLayout({ name, line: toLine(move(preset('today'), 'brief', side)), names: {} });
export const petCode = (name: string, body = '#7cc9a2') =>
  toPet({
    ...{ name, kind: 'parts', body, mark: '#f08a72' },
    ...{ ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'none' },
  });
export const PLUGIN = '(pr) => [{ big: pr.files.length }]';
/** What is in the made-up marketplace: one of each kind. */
export const goods = (): Raw[] => [
  item('plugins', 'How many', { owner: 'kim' }, { 'plugin.ts': PLUGIN }),
  item('layouts', 'Brief right', {}, { 'code.txt': layoutCode('Brief right', 'right') }),
  item('pets', 'Kueh', {}, { 'code.txt': petCode('Kueh') }),
];
