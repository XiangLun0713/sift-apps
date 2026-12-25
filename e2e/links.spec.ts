import type { Page } from '@playwright/test';
import type { LinkPlace, Remark } from '../src/api';
import type { Spot } from '../src/links/address';
import { expect, type Sift, test } from './sift';
import { file, HEAD, many, pull, type World } from './world';

const wrap = (url: string) =>
  `https://eur03.safelinks.protection.outlook.com/?url=${encodeURIComponent(url)}&data=05%7Crobin%40example.com%7C0&reserved=0`;
/** Puts something on the page the way the clipboard would, without needing one. */
const paste = (sift: Sift, text: string, html = '') =>
  sift.page.evaluate(
    ([text, html]) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text!);
      clipboardData.setData('text/html', html!);
      const event = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
      (document.activeElement ?? document.body).dispatchEvent(event);
    },
    [text, html],
  );

test('⌘K opens the PR behind an Outlook link, and never searches for the link', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  const search = sift.dialog('Search');
  await expect(search.getByRole('textbox')).toBeFocused();
  const link = wrap('https://github.com/acme/web/pull/13?email_token=MADEUP#issuecomment-7');
  await paste(sift, 'Your review is wanted', `<a href="${link.replaceAll('&', '&amp;')}">Your review is wanted</a>`);
  await expect(search.getByRole('textbox')).toHaveValue('https://github.com/acme/web/pull/13#issuecomment-7');
  await expect(search.locator('.o').first()).toContainText('Open web #13');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');

  await sift.press('Meta+k');
  await search.getByRole('textbox').fill(wrap('https://example.com/a'));
  await expect(search).toContainText('No match.');
  await sift.wait();
  expect(await sift.calls('find_prs')).toEqual([]);
});

test('⌘K lists every PR in what you paste', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  const search = sift.dialog('Search');
  await expect(search.getByRole('textbox')).toBeFocused();
  await paste(sift, 'https://github.com/acme/web/pull/13\nhttps://github.com/acme/web/pull/11');
  await expect(search.locator('.o')).toContainText([/Open web #13/, /Open web #11/]);
});

/** What a link from outside does: Sift is told the PR and the place in it. */
const follow = (sift: Sift, number: number, spot: Spot) =>
  sift.page.evaluate(
    ([number, spot]) => {
      const { status } = window.__fake.world;
      Object.assign(status, { opened: { owner: 'acme', repo: 'web', number }, spot, opens: status.opens + 1 });
      window.__fake.fire('changed');
    },
    [number, spot] as const,
  );
const shows = (w: World, place: LinkPlace | null) => {
  w.answers.link_place = place;
};
const remark = (id: string, over: Partial<Remark> = {}): Remark => ({
  id,
  who: 'kim',
  bot: false,
  at: '2026-01-06T08:00:00Z',
  review: '',
  html: `<p>Said in ${id}</p>${'<p>More</p>'.repeat(8)}`,
  hidden: false,
  reactions: [],
  ...over,
});
const inView = (page: Page, text: string) =>
  expect(page.locator('.rem', { hasText: text })).toBeInViewport({ ratio: 0.3 });

test('a link to a comment on a line lands on its thread, each time', async ({ sift, page }) => {
  await sift.open((w) => {
    w.answers.link_place = { kind: 'thread', id: 'T1', path: 'src/mine.ts', line: 3 };
  });
  await sift.pick('Tidy the docs');
  for (let i = 0; i < 2; i++) {
    await follow(sift, 21, { kind: 'line comment', id: '9' });
    await expect(sift.brief.locator('h1')).toHaveText('My ready change');
    await expect(page.locator('#T1.at')).toBeInViewport();
    await sift.press('1');
    await sift.pick('Tidy the docs');
  }
  expect((await sift.calls('link_place'))[0]).toEqual({
    pr: { owner: 'acme', repo: 'web', number: 21 },
    spot: { kind: 'line comment', id: '9' },
    paths: [],
  });
});

test('a comment newer than the last sync lands on its line, and Sift syncs', async ({ sift, page }) => {
  await sift.open((w) => {
    // Words beside code start folded.
    const made = pull(14, 'Add a guide', [file('src/a.ts', ['x']), file('docs/long.md', many(400, 'row'))]);
    w.queue.queue.asked.push(made.pr);
    w.files[`acme/web#14@${HEAD}`] = made.files;
    shows(w, { kind: 'thread', id: 'NEW', path: 'docs/long.md', line: 300 });
  });
  await follow(sift, 14, { kind: 'line comment', id: '9' });
  await expect(page.locator('#diff .l2[data-on]')).toBeInViewport();
  await expect(page.locator('#diff .l2[data-on]')).toContainText('row298');
  expect(await sift.calls('check_now')).toHaveLength(1);
});

test('a link to a comment on the whole PR shows it, also an older one or one by a bot', async ({ sift, page }) => {
  await sift.open((w) => {
    const all = [1, 2, 3, 4, 5, 6].map((n) => remark(`C${n}`));
    w.talk.remarks = [...all, remark('B1', { who: 'ci', bot: true })];
    shows(w, { kind: 'remark', id: 'C1' });
  });
  await follow(sift, 13, { kind: 'comment', id: '7' });
  await inView(page, 'Said in C1');
  await sift.news((w) => {
    w.answers.link_place = { kind: 'remark', id: 'B1' };
  });
  await follow(sift, 13, { kind: 'comment', id: '8' });
  await inView(page, 'Said in B1');
});

test('a link to a comment unfolds the comments', async ({ sift, page }) => {
  await sift.open((w) => {
    w.talk.remarks = [remark('C1')];
    shows(w, { kind: 'remark', id: 'C1' });
  });
  await sift.pick('Change sign-in');
  await page.locator('[id="section panels/comments"]').click();
  await expect(page.locator('#remarks')).toBeHidden();
  await follow(sift, 13, { kind: 'comment', id: '7' });
  await inView(page, 'Said in C1');
});

test('a link to a line of a file lands on it, on the old side too', async ({ sift, page }) => {
  await sift.open((w) => {
    const was = { ...file('src/b.ts', []), del: 2, patch: '@@ -5,3 +5,1 @@\n stays\n-went first\n-went last' };
    const made = pull(14, 'Remove two lines', [file('src/a.ts', ['x']), was]);
    w.queue.queue.asked.push(made.pr);
    w.files[`acme/web#14@${HEAD}`] = made.files;
    shows(w, { kind: 'file', path: 'src/b.ts', line: 7, side: 'LEFT' });
  });
  await follow(sift, 14, { kind: 'file', id: 'f'.repeat(64), line: 7, side: 'LEFT' });
  await expect(page.locator('#diff .l2[data-on]')).toContainText('went last');
  expect((await sift.calls('link_place'))[0]).toMatchObject({ paths: ['src/a.ts', 'src/b.ts'] });
});

test('a link to a commit shows that commit', async ({ sift, page }) => {
  await sift.open((w) => {
    const commit = { title: 'Second step', body: '', who: 'kim', at: '2026-01-06T08:00:00Z', merge: false, ci: '' };
    w.answers.commits = [
      { ...commit, oid: 'c'.repeat(40), title: 'First step' },
      { ...commit, oid: 'd'.repeat(40) },
    ];
  });
  await follow(sift, 13, { kind: 'commit', id: 'ddddddd' });
  await expect(page.locator('#diff')).toContainText('Second step');
  await follow(sift, 13, { kind: 'commit', id: 'eeeeeee' });
  await expect(sift.toast).toContainText('That commit is not in this PR now');
});

test('a link to a comment that is gone still opens the PR, and says so', async ({ sift }) => {
  await sift.open((w) => shows(w, null));
  await follow(sift, 13, { kind: 'comment', id: '7' });
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(sift.toast).toContainText('That comment is gone, or too old to show here');
});

test('pasting a link outside a text box opens it, and several give a list', async ({ sift }) => {
  await sift.open((w) => shows(w, null));
  await sift.pick('Tidy the docs');
  await paste(sift, 'just words');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await paste(sift, wrap('https://github.com/Acme/web/pull/13?email_token=MADEUP#discussion_r9'));
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect.poll(() => sift.calls('link_place')).toHaveLength(1);

  await paste(sift, 'https://github.com/acme/web/pull/11 https://github.com/initech/web/pull/7#issuecomment-1');
  const list = sift.dialog('Pasted links');
  await expect(list.getByRole('button', { name: 'web #11 · Tidy the docs' })).toBeFocused();
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');

  await paste(sift, wrap('https://github.com/initech/web/pull/7?email_token=MADEUP#issuecomment-1'));
  await expect(list).toContainText('initech is not in Settings');
  await sift.press('Enter');
  expect(await sift.calls('browse')).toEqual([{ url: 'https://github.com/initech/web/pull/7#issuecomment-1' }]);
});

test('a link to a PR in a description opens here, and any other in the browser', async ({ sift, page }) => {
  const link = (href: string, text: string) => `<a href="${href}">${text}</a> `;
  await sift.open((w) => {
    w.description =
      link('https://github.com/acme/web/pull/11', 'the docs') +
      link('https://github.com/initech/web/pull/7', 'theirs') +
      link('https://example.com/a', 'a page');
  });
  await sift.pick('Change sign-in');
  await sift.press('b');
  const press = (name: string, modifiers?: 'Meta'[]) => page.getByRole('link', { name }).click({ modifiers });
  await press('theirs');
  await expect(sift.toast).toContainText('initech is not among the organisations in Settings');
  await press('a page');
  await press('the docs', ['Meta']);
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await press('the docs');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  expect((await sift.calls('browse')).map((c) => c.url)).toEqual([
    'https://github.com/initech/web/pull/7',
    'https://example.com/a',
    'https://github.com/acme/web/pull/11',
  ]);
});

test('an Outlook link pasted into a comment gets short, and undo brings it back', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('c');
  const box = sift.brief.getByRole('textbox', { name: 'Comment', exact: true });
  await expect(box).toBeFocused();
  await sift.type('Same as ');
  const link = wrap('https://github.com/acme/web/pull/11?email_token=MADEUP#issuecomment-7');
  await paste(sift, link);
  await expect(box).toHaveValue('Same as https://github.com/acme/web/pull/11#issuecomment-7');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  const saved = JSON.stringify(await sift.calls('save_draft'));
  expect(saved).toContain('issuecomment-7');
  expect(saved).not.toContain('outlook');
  await page.evaluate(() => document.execCommand('undo'));
  await expect(box).toHaveValue(`Same as ${link}`);
});
