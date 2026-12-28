import type { Page } from '@playwright/test';
import { farFiles, finder, LINES, open, scrollTo } from './far';
import { expect, type Sift, test } from './sift';

/** Every test here has to reach a line that is far from what is drawn at first. */
const LONG = 'src/long.ts';
const END = 'src/zend.ts';
const fileOf = (sift: Sift, path: string) => sift.diff.locator('.f', { hasText: path.split('/').pop()! });
const row = (sift: Sift, path: string, n: number) => fileOf(sift, path).locator(`.l2[data-now="${n}"]`);
/** Goes to the start of a file with a press on the chart. */
const goFile = (sift: Sift, n: number) =>
  sift.diff.locator(`.sieve button[data-file="${n}"]`).first().click({ force: true });
const drawn = (sift: Sift) => sift.diff.locator('.l2').count();
const on = (page: Page) => page.locator('#diff [data-on]');
/** The line in the middle of the view: its words, and how far down it stands. */
const middle = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('#diff')!.getBoundingClientRect();
    const all = [...document.querySelectorAll<HTMLElement>('#diff .l2')];
    const at = all.find((r) => r.getBoundingClientRect().top > box.top + box.height / 2)!;
    return { words: at.children[3]!.textContent, now: Number(at.dataset.now), top: at.getBoundingClientRect().top };
  });
/** Where the line with these words stands now. Not a number when it is not drawn. */
const topOf = (sift: Sift, words: string) =>
  sift.diff
    .locator('.l2')
    .evaluateAll(
      (all, said) => all.find((r) => r.children[3]!.textContent === said)?.getBoundingClientRect().top ?? Number.NaN,
      words,
    );

test('a large PR opens with under a tenth of its lines drawn, and with the name of every file', async ({ sift }) => {
  await open(sift);
  await expect(sift.diff.locator('.f .fh')).toHaveCount(42);
  expect(await drawn(sift)).toBeLessThan(farFiles().reduce((n, f) => n + f.add + f.del, 0) / 10);
  // A very long file is drawn in pieces too.
  await goFile(sift, 40);
  await expect(row(sift, LONG, 1)).toBeInViewport();
  expect(await fileOf(sift, LONG).locator('.l2').count()).toBeLessThan(LINES / 10);
});

test('the line you look at stays where it is while the lines around it are drawn', async ({ sift, page }) => {
  await open(sift);
  /** Scrolls this far at each frame. The answer is how far a line on screen was moved by anything but the scrolling. */
  const walk = (by: number, times: number) =>
    page.evaluate(
      async ([by, times]) => {
        const pane = document.querySelector('#diff')!;
        const box = pane.getBoundingClientRect();
        let [most, blank] = [0, 0];
        for (let i = 0; i < times; i++) {
          const heard = new Promise((then) => pane.addEventListener('scroll', then, { once: true }));
          pane.scrollTop += by;
          const inside = (y: number) => y > box.top + 120 && y < box.bottom;
          const line = [...pane.querySelectorAll('.l2')].find((r) => inside(r.getBoundingClientRect().top));
          const before = line?.getBoundingClientRect().top ?? 0;
          await heard;
          if (line) most = Math.max(most, Math.abs(line.getBoundingClientRect().top - before));
          const places = [...pane.querySelectorAll('.undrawn')].map((e) => e.getBoundingClientRect());
          if (places.some((r) => r.bottom > box.top + 120 && r.top < box.bottom)) blank++;
        }
        return { most, blank };
      },
      [by, times] as const,
    );
  await scrollTo(page, 10_000_000);
  await expect(row(sift, END, 30)).toBeInViewport();
  // Up from the end, everything above is still a guess.
  const up = await walk(-700, 40);
  expect(up.blank).toBe(0);
  expect(up.most).toBeLessThan(3);
  await scrollTo(page, 0);
  await expect(row(sift, 'src/part00.ts', 1)).toBeInViewport();
  const down = await walk(700, 20);
  expect(down.blank).toBe(0);
  expect(down.most).toBeLessThan(3);
});

test('a jump draws what is in view, and then the lines one screen ahead without moving it', async ({ sift, page }) => {
  await open(sift);
  /** How many places without lines are in view and within a screen of it, and the line that you read. */
  const look = (to?: number) =>
    page.evaluate(async (top) => {
      const pane = document.querySelector('#diff')!;
      if (top !== undefined) {
        const heard = new Promise((then) => pane.addEventListener('scroll', then, { once: true }));
        pane.scrollTop = top;
        await heard;
      }
      // All in one go, before another frame can draw more.
      const box = pane.getBoundingClientRect();
      const places = [...pane.querySelectorAll('.undrawn')].map((e) => e.getBoundingClientRect());
      const blank = (far: number) => places.filter((r) => r.bottom > box.top - far && r.top < box.bottom + far).length;
      const rows = [...pane.querySelectorAll('.l2')];
      const line = rows.find((r) => r.getBoundingClientRect().top > box.top + box.height / 2)!;
      const at = Math.round(line.getBoundingClientRect().top);
      return { inView: blank(0), near: blank(box.height), words: line.children[3]!.textContent, at };
    }, to);
  // The clock of the tests runs on by itself, and a frame between the scroll and the look would draw more.
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await page.clock.runFor(1_000);
  const first = await look(30_000);
  expect(first.inView).toBe(0);
  expect(first.near).toBeGreaterThan(0);
  await page.clock.runFor(1_000);
  const then = await look();
  expect(then.near).toBe(0);
  expect(then.words).toBe(first.words);
  expect(Math.abs(then.at - first.at)).toBeLessThan(2);
});

test('find counts every match from the start, and goes to those that are not drawn', async ({ sift, page }) => {
  await open(sift);
  await sift.press('Meta+f');
  // Once as itself, and once in far1000 to far1009.
  await sift.type('const far100');
  await expect(finder(page)).toContainText('1 of 11');
  await expect(row(sift, LONG, 100)).toBeInViewport();
  await sift.press('Meta+g');
  await expect(finder(page)).toContainText('2 of 11');
  await expect(row(sift, LONG, 1000)).toBeInViewport();
  await sift.press('Shift+Meta+g');
  await sift.press('Shift+Meta+g');
  await expect(finder(page)).toContainText('11 of 11');
  await expect(row(sift, LONG, 1009)).toBeInViewport();
  expect(await page.evaluate(() => [...CSS.highlights.get('find-now')!].map(String))).toEqual(['const far100']);

  // Drawing more lines changes neither the count nor which one you are at.
  await scrollTo(page, 0);
  await expect(finder(page)).toContainText('11 of 11');
  // In any case. An unchanged line counts once (51 to 53), and a replaced one on both sides (5, and 54 to 59).
  await finder(page).getByRole('textbox').fill('CONST P39_1 =');
  await expect(finder(page)).toContainText('1 of 1');
  await finder(page).getByRole('textbox').fill('p39_5');
  await expect(finder(page)).toContainText('of 17');
  await finder(page).getByRole('textbox').fill('word');
  await expect(finder(page)).toContainText('2,000+');
});

test('typing in find starts from where you read', async ({ sift, page }) => {
  await open(sift);
  await goFile(sift, 20);
  await expect(row(sift, 'src/part20.ts', 1)).toBeInViewport();
  await page.clock.runFor(1_000);
  await sift.press('Meta+f');
  await finder(page).getByRole('textbox').fill('_1 =');
  // Of every file one line, and the twenty files above come first.
  await expect(finder(page)).toContainText('21 of 40');
});

test('without anything from Claude, left and right go through every change', async ({ sift, page }) => {
  await open(sift);
  const at = sift.diff.locator('.step .pos');
  await expect(at).toHaveText('0 of 162');
  await sift.press('ArrowRight');
  await expect(at).toHaveText('1 of 162');
  await sift.press('ArrowLeft');
  await expect(at).toHaveText('162 of 162');
  await expect(sift.diff.locator('.hs.at')).toContainText('const end1 =');
  await expect(sift.diff.locator('.hs.at')).toBeInViewport();
  await sift.press('ArrowLeft');
  await expect(sift.diff.locator('.hs.at')).toContainText('const far1 =');
  await sift.press('ArrowLeft');
  await expect(at).toHaveText('160 of 162');
  await expect(sift.diff.locator('.hs.at')).toContainText('p39_154');
  await expect(sift.diff.locator('.hs.at')).toBeInViewport();
  await page.clock.runFor(1_000);
  await expect(sift.diff.locator('.hs.at')).toBeInViewport();
});

test('a question, a comment and a file Claude has not read are found far down', async ({ sift, page }) => {
  await open(sift, (w) => {
    w.questions.all = [
      { path: 'src/long.ts', line: 1500, lines: 2, question: 'Is this one right?', why: '', comment: 'Why?' },
    ];
    w.queue.briefs['acme/web#13']!.unread = [{ path: 'src/zend.ts', why: 'long' }] as never[];
    w.queue.queue.asked[2]!.reviewThreads.nodes = [
      { id: 'T7', isResolved: false, path: 'src/long.ts', line: 2100, comments: { nodes: [] } },
    ];
  });
  await sift.press('ArrowRight');
  await expect(sift.diff.locator('.qa.at')).toContainText('Is this one right?');
  await expect(sift.diff.locator('.qa.at')).toBeInViewport();
  await expect(row(sift, LONG, 1500)).toBeInViewport();
  // From the question on, line by line.
  await sift.press('Shift+ArrowDown');
  await sift.press('Shift+ArrowDown');
  await expect(on(page)).toHaveAttribute('data-now', '1501');
  await sift.press('ArrowRight');
  await expect(sift.diff.locator('.nor')).toBeInViewport();
  await sift.brief.getByRole('button', { name: '1 open thread' }).click();
  await expect(sift.diff.locator('#T7')).toBeInViewport();
  await expect(row(sift, LONG, 2100)).toBeInViewport();
});

test('a comment you write stays while you scroll, and the way back to it works', async ({ sift, page }) => {
  await open(sift);
  await goFile(sift, 41);
  await expect(row(sift, END, 20)).toBeInViewport();
  await page.clock.runFor(1_000);
  await row(sift, END, 20).locator('[data-line]').last().click();
  await sift.type('Half a thought');
  const box = sift.diff.getByRole('textbox', { name: 'Comment' });
  await box.evaluate((e: HTMLTextAreaElement) => e.setSelectionRange(5, 6));
  await scrollTo(page, 0);
  await scrollTo(page, 60_000);
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('Half a thought');
  expect(await box.evaluate((e: HTMLTextAreaElement) => [e.selectionStart, e.selectionEnd])).toEqual([5, 6]);
  // Another PR and back: nothing is drawn yet, and the comment is there to go to.
  await box.blur();
  await sift.pick('Tidy the docs');
  await sift.pick('Change sign-in');
  await expect(box).toHaveValue('Half a thought');
  await sift.press('ArrowRight');
  await expect(box).toBeInViewport();
});

test('lines you opened far down are still open when you come back', async ({ sift, page }) => {
  await open(sift);
  await goFile(sift, 30);
  const file = fileOf(sift, 'src/part30.ts');
  await file.getByRole('button', { name: 'Show all 34 hidden lines' }).first().click();
  await expect(file.getByText('line 30', { exact: true }).first()).toBeVisible();
  await page.clock.runFor(1_000);
  await scrollTo(page, 0);
  await expect(row(sift, 'src/part00.ts', 1)).toBeInViewport();
  await goFile(sift, 30);
  await expect(file.locator('[data-now="17"]')).toBeInViewport();
  await expect(file.locator('[data-now="50"]')).toHaveCount(1);
});

test('⇧↓ and ⇧↑ go on where the drawn lines end, and from one file to the next', async ({ sift, page }) => {
  await open(sift);
  await goFile(sift, 40);
  await expect(row(sift, LONG, 1)).toBeInViewport();
  await page.clock.runFor(1_000);
  await row(sift, LONG, 1).locator('span').last().click();
  await expect(on(page)).toHaveAttribute('data-now', '1');
  for (let n = 2; n <= 100; n++) await sift.press('Shift+ArrowDown');
  await expect(on(page)).toHaveAttribute('data-now', '100');
  await expect(on(page)).toBeInViewport();
  for (let n = 99; n >= 0; n--) await sift.press('Shift+ArrowUp');
  // The file above ends with an unchanged line.
  await expect(on(page)).toContainText('p39_166');
  await expect(on(page)).toBeInViewport();
});

test('a press on the chart goes to its line, and the frame shows where you are', async ({ sift, page }) => {
  await open(sift);
  const bars = sift.diff.locator('.sieve button[data-file="40"]');
  const n = await bars.count();
  const at = Math.floor(n * 0.75);
  await bars.nth(at).click({ force: true });
  await page.clock.runFor(1_000);
  const { now } = await middle(page);
  expect(Math.abs(now - (at / n) * LINES)).toBeLessThan(60);
  const [bar, frame] = [await bars.nth(at).boundingBox(), await sift.diff.locator('.sieve .here').boundingBox()];
  expect(Math.abs(frame!.x - bar!.x)).toBeLessThan(12);
});

/** Goes to a line in the middle of the long file, and says what is on screen there. */
const readAt = async (sift: Sift, page: Page) => {
  await sift.diff.locator('.sieve button[data-file="40"]').nth(20).click({ force: true });
  await page.clock.runFor(1_500);
  return middle(page);
};

test('a push leaves you at the line you were reading', async ({ sift, page }) => {
  await open(sift);
  const { words, top } = await readAt(sift, page);
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    const head = 'b'.repeat(40);
    const [first, ...rest] = w.files[`acme/web#13@${pr.headRefOid}`]!;
    const more = Array.from({ length: 30 }, (_, i) => `+const fresh${i} = 1;`).join('\n');
    const patch = `${first!.patch}\n@@ -300,0 +300,30 @@\n${more}`;
    w.files[`acme/web#13@${head}`] = [{ ...first!, path: 'src/aaa.ts' }, { ...first!, patch }, ...rest];
    pr.headRefOid = head;
  });
  await expect(sift.diff.locator('.f .fh')).toHaveCount(43);
  await expect.poll(async () => Math.abs((await topOf(sift, words!)) - top)).toBeLessThan(3);
  await page.clock.runFor(1_000);
  expect(Math.abs((await topOf(sift, words!)) - top)).toBeLessThan(3);
});

test('folding a file far down leaves its name where it was', async ({ sift, page }) => {
  await open(sift);
  await readAt(sift, page);
  const head = fileOf(sift, LONG).locator('.fh');
  const { y } = (await head.boundingBox())!;
  await sift.press('v');
  await expect(fileOf(sift, LONG).locator('.code')).toHaveCount(0);
  await expect(head).toBeInViewport();
  expect(Math.abs((await head.boundingBox())!.y - y)).toBeLessThan(3);
  // A file above that folds moves nothing.
  await sift.press('v');
  const { words, top } = await readAt(sift, page);
  await page.evaluate(() => document.querySelector<HTMLElement>('#f3 .fold')!.click());
  await expect(page.locator('#f3 .code')).toHaveCount(0);
  expect(Math.abs((await topOf(sift, words!)) - top)).toBeLessThan(3);
});

test('"Show the whole diff" keeps the line you read, and shows the rest around it', async ({ sift, page }) => {
  await open(sift, (w) => {
    const pr = w.queue.queue.asked[2]!;
    const now = w.files[`acme/web#13@${pr.headRefOid}`]!;
    const old = 'c'.repeat(40);
    // You reviewed all but the last 40 lines of the long file.
    w.files[`acme/web#13@${old}`] = now.map((f) =>
      f.path === 'src/long.ts' ? { ...f, patch: f.patch!.split('\n').slice(0, -40).join('\n') } : f,
    );
    pr.viewerLatestReview = { state: 'COMMENTED', submittedAt: '2026-01-06T08:00:00Z', commit: { oid: old } };
  });
  await expect(sift.diff).toContainText('Since your review');
  await expect(sift.diff.locator('.f')).toHaveCount(1);
  await scrollTo(page, 300);
  const { words, top } = await middle(page);
  await sift.press('w');
  await expect(sift.diff.locator('.f')).toHaveCount(42);
  expect(Math.abs((await topOf(sift, words!)) - top)).toBeLessThan(3);
  await expect(row(sift, LONG, LINES - 45)).toHaveCount(1);
});

test('one commit works the same, and closing it brings you back to your line', async ({ sift, page }) => {
  await open(sift, (w) => {
    const about = { body: '', who: 'kim', at: '2026-01-06T08:00:00Z', merge: false, ci: '' };
    w.answers.commits = [{ ...about, oid: 'c'.repeat(40), title: 'First step' }];
    w.answers.commit_files = w.files[`acme/web#13@${'a'.repeat(40)}`];
  });
  const { words, top } = await readAt(sift, page);
  await sift.brief.locator('summary', { hasText: 'Commits' }).click();
  await sift.brief.getByText('First step').click();
  await expect(sift.diff).toContainText('Commit ccccccc');
  await expect(sift.diff.locator('.pos')).toHaveText('0 of 162');
  expect(await drawn(sift)).toBeLessThan(500);
  await sift.press('ArrowLeft');
  await expect(sift.diff.locator('.hs.at')).toContainText('const end1 =');
  await expect(sift.diff.locator('.hs.at')).toBeInViewport();
  await sift.press('Meta+f');
  await sift.type('const far1200 ');
  await expect(finder(page)).toContainText('1 of 1');
  await expect(row(sift, LONG, 1200)).toBeInViewport();
  await sift.press('Escape');
  await sift.press('Escape');
  await expect(sift.diff).not.toContainText('Commit ccccccc');
  await expect.poll(async () => Math.abs((await topOf(sift, words!)) - top)).toBeLessThan(3);
});

test('a guarded line that is not drawn stops the approval and is shown', async ({ sift, page }) => {
  await page.addInitScript(() => {
    const guard = { id: 'g', repo: 'acme/web', path: 'src/part30.ts', before: '', after: '' };
    const text = `const old_p30_160 = make('${'word '.repeat(2)}', 160);`;
    localStorage.setItem('sift.guards', JSON.stringify([{ ...guard, text }]));
  });
  await open(sift);
  await sift.hold('a', 1_500);
  await expect(sift.toast).toContainText('a line you guard');
  await expect(sift.diff.locator('.gd.hit')).toBeInViewport();
  await expect(on(page)).toContainText('old_p30_160');
  await goFile(sift, 41);
  await expect(row(sift, END, 1)).toBeInViewport();
  await sift.press('Shift+B');
  await expect(on(page)).toContainText('old_p30_160');
  await expect(on(page)).toBeInViewport();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a line that was not drawn was not seen', async ({ sift, page }) => {
  await open(sift);
  const seen = async () => {
    const words = await sift.brief.getByText('have been on your screen.').innerText();
    return Number(words.split(' of ')[0]!.replace(',', ''));
  };
  await page.clock.runFor(2_000);
  const first = await seen();
  expect(first).toBeGreaterThan(5);
  expect(first).toBeLessThan(100);
  await scrollTo(page, 10_000_000);
  await page.clock.runFor(2_000);
  const both = await seen();
  expect(both).toBeGreaterThan(first);
  expect(both).toBeLessThan(200);
  // All of these files are still to be opened, though you went past every one of them.
  await expect(sift.brief.locator('.ways')).toContainText('part01.ts');
  expect((await sift.calls('review')).length).toBe(0);
});

test('who else uses a name goes to a line that is not drawn', async ({ sift, page }) => {
  await open(sift, (w) => {
    const uses = [{ path: 'src/long.ts', line: 1800, text: `const far1800 = make('${'word '.repeat(3)}', 1800);` }];
    w.answers.who_uses = { uses, more: false, from: null };
  });
  await sift.press('i');
  await sift.brief.locator('.uses').getByRole('button', { name: /1800/ }).click();
  await expect(on(page)).toHaveAttribute('data-now', '1800');
  await expect(on(page)).toBeInViewport();
});
