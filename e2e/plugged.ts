/** Helpers for the tests of what plugins add to Sift. */
import type { Page } from '@playwright/test';
import type { Sift } from './sift';

type Says = Record<string, object>;
export type Made = { fills: string[]; says: Says; late?: boolean };
/** Puts plugins in the folder and turns them on, before Sift starts. */
export async function on(page: Page, plugins: Record<string, Made>) {
  const all = Object.entries(plugins).map(([name, { fills, says, late }]) => ({
    name,
    code: `({ fills: [${fills.map((f) => `'${f}'`).join(', ')}], run: ${late ? 'late' : 'pr => 0'} }) /* says ${JSON.stringify(says)} */`,
    problem: null,
  }));
  await page.addInitScript((made) => {
    if (sessionStorage.getItem('fake.plugins')) return;
    sessionStorage.setItem('fake.plugins', JSON.stringify(made));
    localStorage.setItem('sift.plugins', JSON.stringify(made.map((p) => p.name)));
  }, all);
}
/** Two that you added before, both off: one that counts the files of a PR, and one that says nothing. */
export const added = (page: Page) =>
  page.addInitScript(() => {
    if (sessionStorage.getItem('fake.plugins')) return;
    const all = [
      { name: 'Count files', code: '(pr) => [{ big: pr.files.length }]' },
      { name: 'Stay quiet', code: '() => []' },
    ];
    sessionStorage.setItem('fake.plugins', JSON.stringify(all.map((p) => ({ ...p, source: p.code }))));
  });
export const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
export const words = (sift: Sift, title: string) => row(sift, title).locator('.pwords small');
export const mark = (sift: Sift) => sift.diff.locator('.pmark');
/** Lets a round over all PRs begin. */
export const ahead = (page: Page) => page.clock.runFor(1_000);
export const flip = async (sift: Sift, name: string, to: boolean) => {
  await sift.settings('Plugins');
  await sift.brief.getByLabel(`Turn on ${name}`).setChecked(to);
  await sift.press('Escape');
};
export const text = (t: string) => ({ text: t });
export const line = (n: number, t: string, path = 'src/auth/token.ts') => ({ path, line: n, text: t });

/** What you go by when you decide: the list with its order and risks, the facts, the code, and what you can press. */
export const decides = (page: Page) =>
  page.evaluate(() => {
    const copy = document.querySelector('#app')!.cloneNode(true) as HTMLElement;
    for (const e of copy.querySelectorAll('.pwords, .pmark, .added')) e.remove();
    const all = (s: string) => [...copy.querySelectorAll(s)];
    return {
      rows: all('#rows .grp, #rows .row').map((e) => `${e.querySelector('.grain')?.className} ${e.textContent}`),
      sorts: all('#lhead option').map((e) => e.textContent),
      brief: all('#brief')[0]?.textContent,
      code: all('#diff .l2').map((e) => e.textContent),
      actions: all('#act button').map((e) => `${e.className} ${e.hasAttribute('disabled')} ${e.textContent}`),
    };
  });
