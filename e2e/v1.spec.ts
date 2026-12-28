import type { Page } from '@playwright/test';
import { story } from '../scripts/pictures/story';
import { expect, type Sift, test } from './sift';
import { file, HEAD, type World } from './world';

/** Everything v1 can hold at once: each group of both lists has a row. */
const everything = (w: World) => {
  Object.assign(w, story());
  const at = (number: number) => ({ owner: 'acme', repo: 'web', number });
  const commit = 'c'.repeat(40);
  const path = 'src/orders/submit.ts';
  w.questions.all = [
    { path, line: 19, lines: 2, question: 'Is sending twice safe?', why: 'The reply may be lost.', comment: 'Is it?' },
  ];
  w.clashes = [{ a: at(482), b: at(480), files: [path] }];
  w.permissions = [{ id: 1, door: 'Codex', what: 'install the packages', exactly: 'bun install', why: 'They moved.' }];
  w.merged = [
    {
      pr: at(487),
      title: 'Load photos sooner',
      base: 'main',
      commit: HEAD,
      at: '2026-01-07T07:00:00Z',
      state: { is: 'broke', checks: [{ name: 'unit', url: 'https://ci.example.com/1' }], sure: true, with: [] },
      revert: null,
    },
  ];
  const branch = 'fix/a-long-name-for-an-empty-basket';
  w.branches = [
    {
      at: { owner: 'acme', repo: 'web', branch },
      commit,
      title: 'Say it when empty',
      base: 'main',
      pushed: '2026-01-07T08:40:00Z',
      commits: 1,
    },
  ];
  w.look = {
    commits: [{ oid: commit, text: 'Say it when empty' }],
    files: [file('src/basket.ts', ['x'])],
    template: '',
  };
  w.files[`acme/web#0@${commit}`] = w.look.files!;
  w.doors.all = [{ name: 'Codex', owners: ['acme'], code: true, key: 'k'.repeat(24), seen: null, kept: 3, dropped: 1 }];
  w.taste = ['Ask what happens when a date is missing.'];
};

/** Words and buttons in the second and third column that are cut off, or that lie over each other. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const named = (e: Element) =>
      `${e.tagName} ${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 40)}`;
    for (const column of document.querySelectorAll('#mid, #code, #act')) {
      const edge = column.getBoundingClientRect().right + 1;
      for (const e of column.querySelectorAll('button, input, select, h1, h2, h3, p, li'))
        if (e.getBoundingClientRect().right > edge) out.push(`cut off: ${named(e)}`);
      for (const e of column.querySelectorAll('.btn, .seg button'))
        if (e.scrollWidth > e.clientWidth + 1) out.push(`too narrow: ${named(e)}`);
      for (const head of column.querySelectorAll('.dh')) {
        const parts = [...head.children].map((e) => {
          const words = document.createRange();
          words.selectNodeContents(e);
          const seen = getComputedStyle(e).overflowX === 'visible' ? words : e;
          return [e, seen.getBoundingClientRect()] as const;
        });
        for (const [i, [e, box]] of parts.entries()) {
          const next = parts.slice(i + 1).find(([, b]) => b.width);
          if (box.width && next && box.right > next[1].left + 1) out.push(`over the next part: ${named(e)}`);
        }
      }
    }
    return out;
  });
const rows = (sift: Sift) => sift.page.locator('#rows .row');

for (const [text, theme] of [
  [10, 'dark'],
  [18, 'light'],
] as const)
  test(`every row and every page of settings fits the smallest window, at text size ${text}`, async ({
    sift,
    page,
  }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript(
      ([size, look]) => {
        localStorage.setItem('sift.text', String(size));
        localStorage.setItem('sift.theme', JSON.stringify(look));
      },
      [text, theme] as const,
    );
    await sift.open(everything);
    const found: Record<string, string[]> = {};
    const look = async (at: string) => {
      await page.clock.runFor(1_000);
      const all = await faults(page);
      if (all.length) found[at] = all;
    };
    for (const view of ['1', '2']) {
      await sift.press(view);
      const count = await rows(sift).count();
      expect(count).toBeGreaterThan(3);
      for (let i = 0; i < count; i++) {
        const row = rows(sift).nth(i);
        await row.click();
        await look((await row.locator('.t').textContent())!);
      }
    }
    await sift.press('Meta+,');
    await sift.dialog('Settings').getByRole('button', { name: 'Keyboard', exact: true }).click();
    const names = await page.locator('#list .row').allTextContents();
    expect(names).toContain('Plugins');
    for (const name of names.filter((n) => n !== 'General')) {
      await page.locator('#rows').getByRole('button', { name, exact: true }).click();
      await expect(sift.brief.locator('h1')).toHaveText(name);
      await look(name);
    }
    expect(found).toEqual({});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1100);
  });
