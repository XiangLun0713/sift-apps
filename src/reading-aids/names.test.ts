import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import { madeIn, namesOf } from './names';

const file = (path: string, ...lines: string[]): ChangedFile => ({
  path,
  status: 'modified',
  add: 1,
  del: 1,
  patch: lines.join('\n'),
});

test('a name is what others could use, in any language Sift colours', () => {
  const lines: [string, string | null][] = [
    ['export const send = () => 1;', 'send'],
    ['export default async function park(o: Order) {', 'park'],
    ['  def save(self):', 'save'],
    ['pub(crate) fn find(dir: &Path) -> bool {', 'find'],
    ['    override fun onStart() {', 'onStart'],
    ['  const local = 1;', null],
    ['send(order);', null],
    ['type Props = {', 'Props'],
  ];
  for (const [text, name] of lines) expect(madeIn(text)).toBe(name);
});

test('a PR changes the names it makes, removes, or changes inside', () => {
  const files = [
    file(
      'src/send.ts',
      '@@ -9,4 +9,4 @@ export function submit(order: Order) {',
      '   const tries = 1;',
      '-  return post(order);',
      '+  return send(order);',
      ' }',
      ' export function quiet() {',
      '   return 1;',
      ' }',
      '-export const MAX = 3;',
    ),
    file('src/send.test.ts', '@@ -1 +1 @@', '+const inTest = 1;'),
    file('data.json', '@@ -1 +1 @@', '+type x'),
  ];
  expect(namesOf(files)).toEqual(['submit', 'MAX']);
});

test('an import after a function does not belong to it', () => {
  const files = [file('a.py', '@@ -1,3 +1,3 @@ def old():', '   pass', '+import os', ' def new():', '+  os.x()')];
  expect(namesOf(files)).toEqual(['new']);
});
