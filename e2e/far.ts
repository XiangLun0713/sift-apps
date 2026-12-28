import type { Page } from '@playwright/test';
import type { ChangedFile } from '../src/model';
import { expect, type Sift } from './sift';
import { HEAD, type World } from './world';

/** Lines of every length, so that many of them wrap and no height can be guessed exactly. */
const line = (name: string, i: number) => `const ${name}${i} = make('${'word '.repeat((i * 7) % 13)}', ${i});`;
export const LINES = 2400;
export const LONG = 'src/long.ts';

/** A file with four changes of ten lines each, which take the place of ten others. */
function part(n: number): ChangedFile {
  const name = `p${n}_`;
  const change = (from: number) => {
    const at = Array.from({ length: 10 }, (_, i) => from + 3 + i);
    return [
      `@@ -${from},16 +${from},16 @@ function part${n}() {`,
      ...[0, 1, 2].map((i) => ` ${line(name, from + i)}`),
      ...at.map((i) => `-${line(`old_${name}`, i)}`),
      ...at.map((i) => `+${line(name, i)}`),
      ...[13, 14, 15].map((i) => ` ${line(name, from + i)}`),
    ];
  };
  const patch = [1, 51, 101, 151].flatMap(change).join('\n');
  return { path: `src/part${String(n).padStart(2, '0')}.ts`, status: 'modified', add: 40, del: 40, patch };
}
function added(path: string, name: string, n: number): ChangedFile {
  const patch = [`@@ -0,0 +1,${n} @@`, ...Array.from({ length: n }, (_, i) => `+${line(name, i + 1)}`)].join('\n');
  return { path, status: 'added', add: n, del: 0, patch };
}
/** More than 5,600 changed lines: forty files, then a very long one, then a short one at the very end. */
export const farFiles = (): ChangedFile[] => [
  ...Array.from({ length: 40 }, (_, n) => part(n)),
  added(LONG, 'far', LINES),
  added('src/zend.ts', 'end', 30),
];

/** Makes "Change sign-in" that large, and tells nothing about where to look in it. */
export function far(w: World) {
  w.files[`acme/web#13@${HEAD}`] = farFiles();
  w.queue.briefs['acme/web#13']!.said.read = [];
}

/** Opens the large PR. */
export const open = async (sift: Sift, change: (w: World) => void = () => {}) => {
  await sift.open((w) => {
    far(w);
    change(w);
  });
  await sift.pick('Change sign-in');
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
};
export const fileOf = (sift: Sift, path: string) => sift.diff.locator('.f', { hasText: path.split('/').pop()! });
export const row = (sift: Sift, path: string, n: number) => fileOf(sift, path).locator(`.l2[data-now="${n}"]`);
/** Goes to the start of a file with a press on the chart. */
export const goFile = (sift: Sift, n: number) =>
  sift.diff.locator(`.sieve button[data-file="${n}"]`).first().click({ force: true });
export const on = (page: Page) => page.locator('#diff [data-on]');
export const finder = (page: Page) => page.locator('#finder');
/** Scrolls, and waits until the page has heard of it. The clock of the tests does not wait for real frames. */
export const scrollTo = (page: Page, top: number) =>
  page.evaluate(async (to) => {
    const pane = document.querySelector('#diff')!;
    const before = pane.scrollTop;
    const heard = new Promise((then) => pane.addEventListener('scroll', then, { once: true }));
    pane.scrollTop = to;
    if (pane.scrollTop !== before) await heard;
  }, top);
