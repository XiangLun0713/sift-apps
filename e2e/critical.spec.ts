import type { Locator } from '@playwright/test';
import type { ChangedFile } from '../src/model';
import { finder, scrollTo } from './far';
import { expect, type Sift, test } from './sift';
import { file, HEAD, keyOf, NEXT_HEAD, pull, type World } from './world';

const KEY = 'acme/web#12';
const patch = (path: string, lines: string[], over: Partial<ChangedFile> = {}): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l[0] === '+').length,
  del: lines.filter((l) => l[0] === '-').length,
  patch: lines.join('\n'),
  ...over,
});
const names = (n: number, what: string) => Array.from({ length: n }, (_, i) => `+const ${what}${i} = names;`);
/** Forty dull lines, a condition that changed, and twenty more dull ones. */
const table = (more: string[] = []) =>
  patch('src/table.ts', [
    '@@ -1,2 +1,42 @@',
    ' const a = one;',
    ...names(40, 'upper'),
    ' const b = one;',
    '@@ -50,3 +90,3 @@',
    ' const c = one;',
    '-  if (paid) return;',
    '+  if (paid && late) return;',
    ' const d = one;',
    `@@ -90,2 +130,${22 + more.length} @@`,
    ' const e = one;',
    ...names(20, 'lower'),
    ...more,
    ' const f = one;',
  ]);
const FILES = [
  table(),
  file(
    'src/zlast.ts',
    names(8, 'last').map((l) => l.slice(1)),
  ),
];
const tell = (w: World, files = FILES) => {
  w.files[`${KEY}@${HEAD}`] = [...files];
  w.queue.briefs[KEY]!.said.read = [];
};
const on = (sift: Sift) => sift.page.addInitScript(() => localStorage.setItem('sift.critical', 'true'));
const open = async (sift: Sift, change: (w: World) => void = () => {}) => {
  await on(sift);
  await sift.open((w) => {
    tell(w);
    change(w);
  });
  await sift.pick('Add a long table');
  await expect(sift.diff.locator('.f').first()).toBeVisible();
};
const closed = (sift: Sift) => sift.diff.locator('.closedcode');
const level = (sift: Sift, name: string | RegExp) => sift.diff.locator('.levels').getByRole('button', { name });
const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
const line = (sift: Sift, words: string): Locator =>
  sift.diff.locator('.l2', { hasText: new RegExp(`${words}(?!\\w)`) });
const sent = async (sift: Sift) => {
  await sift.wait();
  return (await sift.calls('review')).map((c) => (c.pr as { number: number }).number);
};
const search = async (sift: Sift, words: string) => {
  await sift.press('Meta+k');
  await sift.type(words);
  await sift.press('Enter');
};

test('off, the code is as it always was, and one switch under Beta features turns it on', async ({ sift }) => {
  await sift.open((w) => tell(w));
  await sift.pick('Add a long table');
  await expect(line(sift, 'upper3')).toBeVisible();
  await expect(sift.diff.locator('.levels, .closedcode, .whyfirst')).toHaveCount(0);
  await expect(approve(sift)).not.toContainText('not opened');
  await sift.settings('Beta features');
  await sift.page.getByRole('checkbox', { name: 'Show critical code first' }).click();
  await sift.press('Escape');
  await expect(level(sift, 'Critical 2')).toHaveAttribute('aria-pressed', 'true');
  await sift.page.reload();
  await sift.pick('Add a long table');
  await expect(closed(sift).first()).toBeVisible();
});

test('the critical code shows with its reason, and a line says what is not opened', async ({ sift }) => {
  await open(sift);
  await expect(closed(sift)).toHaveText([
    '40 lines not opened: below the level',
    '20 lines not opened: below the level',
    '8 lines not opened: below the level',
  ]);
  await expect(sift.diff.locator('.whyfirst')).toHaveText('A condition changed');
  await expect(line(sift, 'paid && late')).toBeVisible();
  await expect(line(sift, 'upper3')).toHaveCount(0);
  // Also a file with nothing to show is named.
  await expect(sift.diff.locator('.fh')).toHaveCount(2);
  await expect(sift.diff.locator('.fh').last()).toContainText('zlast.ts');
  await expect(sift.diff.locator('.levels button')).toHaveText(['Critical 2', 'All code 70', 'Everything 70']);
});

test('the choices and W open more, and the surely dull code opens last', async ({ sift }) => {
  const comments = Array.from({ length: 6 }, (_, i) => `+// note ${i}`);
  await open(sift, (w) => {
    w.files[`${KEY}@${HEAD}`]!.push(patch('src/notes.ts', ['@@ -1,1 +1,7 @@', ' const a = one;', ...comments]));
  });
  await expect(closed(sift).last()).toHaveText('6 lines not opened: comments');
  await sift.press('w');
  await expect(level(sift, /^All code/)).toHaveAttribute('aria-pressed', 'true');
  await expect(closed(sift)).toHaveText(['6 lines not opened: comments']);
  await sift.press('w');
  await expect(closed(sift)).toHaveCount(0);
  await sift.press('w');
  await expect(closed(sift)).toHaveCount(4);
  await level(sift, /^Everything/).click();
  await expect(closed(sift)).toHaveCount(0);
  await search(sift, 'only the critical code');
  await expect(closed(sift)).toHaveCount(4);
});

test('opening a piece moves nothing above it', async ({ sift, page }) => {
  await open(sift);
  const below = closed(sift).nth(1);
  const top = () => line(sift, 'paid && late').evaluate((e) => e.getBoundingClientRect().top);
  const before = await top();
  const at = (await below.boundingBox())!.y;
  await below.click();
  await expect(line(sift, 'lower0')).toBeVisible();
  expect(await top()).toBe(before);
  expect(Math.abs((await line(sift, 'const e = one').boundingBox())!.y - at)).toBeLessThan(40);
  // Also when it stands at the very top of what you see.
  await scrollTo(page, 60);
  const scrolled = () => page.evaluate(() => document.querySelector('#diff')!.scrollTop);
  const was = await scrolled();
  await closed(sift).first().click();
  await expect(line(sift, 'upper0')).toHaveCount(1);
  expect(await scrolled()).toBe(was);
});

test('the keyboard alone opens a piece, and goes on from its first line', async ({ sift, page }) => {
  await open(sift);
  await closed(sift).first().focus();
  await sift.press('Enter');
  await expect(page.locator('#diff [data-on]')).toContainText('upper0 ');
  await sift.press('Shift+ArrowDown');
  await expect(page.locator('#diff [data-on]')).toContainText('upper1 ');
});

test('what GitHub left out can not be judged, and is never said to be folded', async ({ sift }) => {
  await open(sift, (w) =>
    w.files[`${KEY}@${HEAD}`]!.push(
      { path: 'src/huge.ts', status: 'modified', add: 900, del: 0, patch: null },
      { path: 'logo.png', status: 'added', add: 0, del: 0, patch: null },
    ),
  );
  await expect(sift.diff.locator('.cant')).toHaveText([
    "Can't be judged: GitHub gives no text for it. Look at this file on GitHub.",
    "Can't be judged: it has no text to read. Look at this file on GitHub.",
  ]);
  await expect(approve(sift)).toContainText('968 lines not opened');
  await sift.press('a');
  await expect(sift.toast).toContainText('GitHub left out 900 more.');
  await expect(approve(sift)).toContainText('900 lines not opened');
  // Nothing is left to open, so a press says why it takes a hold.
  await sift.press('a');
  await expect(sift.toast).toContainText('GitHub left out 900 lines, so look there first.');
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 3_000);
  await expect.poll(() => sent(sift)).toEqual([12]);
});

/** A low risk, which a tap approves when all of it is open and was on your screen. */
const words = (w: World) => {
  w.files[`acme/web#11@${HEAD}`] = [
    {
      path: 'docs/a.md',
      status: 'modified',
      add: 40,
      del: 0,
      patch: ['@@ -1,1 +1,41 @@', ' Start', ...Array.from({ length: 40 }, (_, i) => `+Some words ${i}`)].join('\n'),
    },
  ];
};

test('a tap on A opens the rest and says how much, and only then a low risk takes a tap', async ({ sift }) => {
  await open(sift, words);
  await sift.pick('Tidy the docs');
  await expect(approve(sift)).toContainText('40 lines not opened');
  await sift.press('a');
  await expect(sift.toast).toContainText('Here are the 40 lines you had not opened.');
  await expect(line(sift, 'Some words 0')).toBeInViewport();
  await expect(approve(sift)).toHaveText(/^Approve Hold A \d unread$/);
  expect(await sent(sift)).toEqual([]);
  await sift.press('a');
  await expect(line(sift, 'Some words 39')).toBeInViewport();
  await expect(approve(sift)).toHaveText('Approve A');
  expect(await sent(sift)).toEqual([]);
  await sift.press('a');
  await expect.poll(() => sent(sift)).toEqual([11]);
});

test('holding A approves with code not opened, and the button does the same', async ({ sift, page }) => {
  await open(sift, words);
  await sift.pick('Tidy the docs');
  await sift.hold('a', 3_000);
  await expect.poll(() => sent(sift)).toEqual([11]);
  await sift.pick('Add a long table');
  // One click opens the code, and the same click never approves.
  await approve(sift).click();
  await expect(sift.toast).toContainText('Here are the 68 lines');
  expect(await sent(sift)).toEqual([11]);
  await approve(sift).hover();
  await page.mouse.down();
  await page.clock.runFor(3_000);
  await page.mouse.up();
  await expect.poll(() => sent(sift)).toEqual([11, 12]);
});

for (const key of ['Enter', 'Space'])
  test(`a tap of ${key} on the button, or a click, opens a low risk and approves nothing`, async ({ sift }) => {
    await open(sift, words);
    await sift.pick('Tidy the docs');
    if (key === 'Enter') await approve(sift).click();
    else {
      await approve(sift).focus();
      await sift.press(key);
    }
    await expect(closed(sift)).toHaveCount(0);
    expect(await sent(sift)).toEqual([]);
  });

test('⌘K asks once more and says how much is not opened', async ({ sift }) => {
  await open(sift, words);
  await sift.pick('Tidy the docs');
  await search(sift, 'Approve');
  const ask = sift.dialog('Approve');
  await expect(ask).toContainText('40 lines not opened.');
  await ask.getByRole('button', { name: 'Open them first' }).click();
  await expect(ask).toHaveCount(0);
  await expect(line(sift, 'Some words 0')).toBeInViewport();
  expect(await sent(sift)).toEqual([]);
});

test('a file that you marked as viewed is not counted', async ({ sift }) => {
  await open(sift);
  await expect(approve(sift)).toContainText('68 lines not opened');
  await sift.diff.getByRole('checkbox', { name: 'Viewed' }).last().click();
  await expect(approve(sift)).toContainText('60 lines not opened');
});

test('while the files are on their way, a tap does not approve', async ({ sift }) => {
  await on(sift);
  await sift.open((w) => {
    words(w);
    w.slow.files = 60_000;
  });
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await expect(sift.toast).toContainText('without the code. It is still on its way.');
  expect(await sent(sift)).toEqual([]);
});

test('the risk is the same with it on', async ({ sift }) => {
  await open(sift);
  const risk = () => sift.page.locator('#rows [aria-current=true] .grain').first().getAttribute('class');
  const before = await risk();
  await sift.settings('Beta features');
  await sift.page.getByRole('checkbox', { name: 'Show critical code first' }).click();
  await sift.press('Escape');
  await expect(closed(sift)).toHaveCount(0);
  expect(await risk()).toBe(before);
});

test('the search finds code that is closed, and opens it', async ({ sift, page }) => {
  await open(sift);
  await sift.press('Meta+f');
  await finder(page).locator('input').fill('lower7 ');
  await expect(finder(page)).toContainText('1 of 1');
  await expect(line(sift, 'lower7')).toBeInViewport();
  await expect(closed(sift)).toHaveCount(2);
});

test('comments and questions stand open on their lines, and a way to a line opens it', async ({ sift, page }) => {
  await open(sift, (w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 12 && p.repository.owner.login === 'acme')!;
    pr.reviewThreads.nodes = [
      {
        id: 'T9',
        isResolved: false,
        path: 'src/table.ts',
        line: 20,
        comments: {
          nodes: [
            {
              author: { login: 'kim', __typename: 'User' },
              bodyText: 'Why this name?',
              createdAt: '2026-01-06T08:00:00Z',
            },
          ],
        },
      },
    ];
    w.questions.all = [];
    w.queue.briefs['acme/web#12']!.said.read = [{ path: 'src/table.ts', line: 135, lines: 2, why: 'Look here.' }];
  });
  await expect(sift.diff).toContainText('Why this name?');
  await expect(line(sift, 'upper18')).toBeVisible();
  await expect(sift.diff).toContainText('Look here.');
  await expect(line(sift, 'lower4')).toBeVisible();
  await expect(line(sift, 'upper30')).toHaveCount(0);
  // The lines go on into closed code.
  await line(sift, 'upper18').click({ position: { x: 700, y: 6 } });
  await expect(page.locator('#diff [data-on]')).toContainText('upper18 ');
  for (const n of [19, 20, 21, 22, 23, 24]) {
    await sift.press('Shift+ArrowDown');
    await expect(page.locator('#diff [data-on]')).toContainText(`upper${n} `);
  }
});

test('left and right go through the open code only', async ({ sift, page }) => {
  await open(sift);
  await expect(sift.diff.locator('.pos')).toContainText('1');
  await sift.press('ArrowRight');
  await expect(page.locator('#diff .l2.at')).toContainText('paid && late');
  await expect(closed(sift)).toHaveCount(3);
});

test('a PR that fits on the screen looks no different', async ({ sift }) => {
  await open(sift);
  await sift.pick('Change sign-in');
  await expect(line(sift, 'const t0')).toBeVisible();
  await expect(sift.diff.locator('.levels, .closedcode, .whyfirst')).toHaveCount(0);
  await expect(approve(sift)).toHaveText('Approve Hold A');
});

test('after a push, what is new comes first, and is never closed in the whole diff', async ({ sift }) => {
  const now = table(names(6, 'fresh'));
  await on(sift);
  await sift.open((w) => {
    tell(w);
    const pr = w.queue.queue.asked.find((p) => p.number === 12 && p.repository.owner.login === 'acme')!;
    pr.headRefOid = NEXT_HEAD;
    pr.viewerLatestReview = { commit: { oid: HEAD } } as typeof pr.viewerLatestReview;
    w.files[`${KEY}@${NEXT_HEAD}`] = [now, FILES[1]!];
  });
  await sift.pick('Add a long table');
  await expect(sift.diff).toContainText('Since your review');
  await expect(line(sift, 'fresh0')).toBeVisible();
  await expect(closed(sift)).toHaveCount(0);
  await expect(approve(sift)).toHaveText('Approve Hold A');
  await sift.press('w');
  await expect(closed(sift).first()).toBeVisible();
  await expect(line(sift, 'fresh0')).toHaveCount(1);
  await expect(sift.diff.locator('.whyfirst')).toHaveText(['A condition changed', 'New since your review']);
  // More at each press, and then back to what is new.
  for (let i = 0; i < 3; i++) await sift.press('w');
  await expect(sift.diff).toContainText('Since your review');
});

test('a stack shows the critical code of each PR, one after the other', async ({ sift }) => {
  const layers = [
    pull(31, 'Keep the names', [table()], { headRefName: 'names', reviewRequests: { nodes: [] } }),
    pull(32, 'Show the names', [{ ...table(), path: 'src/names.ts' }], { baseRefName: 'names' }),
  ];
  await on(sift);
  await sift.open((w) => {
    w.queue.queue.asked.push({ ...layers[1]!.pr, stack: { size: 2 } });
    w.queue.briefs['acme/web#32'] = w.queue.briefs['acme/web#11']!;
    for (const l of layers) w.files[`${keyOf(l.pr)}@${l.pr.headRefOid}`] = l.files;
    w.answers.stack_layers = { base: 'main', layers: layers.map(({ pr }) => ({ pr, behind: 0 })), forks: false };
  });
  await sift.pick('Show the names');
  await expect(closed(sift)).toHaveCount(2);
  await search(sift, 'whole stack');
  await expect(sift.diff.locator('.stacklayer')).toHaveText(['#31 Keep the names', '#32 Show the names']);
  await expect(level(sift, 'Critical 4')).toHaveAttribute('aria-pressed', 'true');
  await expect(closed(sift)).toHaveCount(4);
  await closed(sift).first().click();
  await expect(line(sift, 'upper3')).toHaveCount(1);
  await sift.press('w');
  await expect(closed(sift)).toHaveCount(0);
  await level(sift, /^Everything/).click();
  await expect(sift.diff.locator('.stacklayer')).toHaveCount(0);
  await expect(sift.diff.locator('.layer').first()).toBeVisible();
  // Each PR keeps the choice, and its own count.
  await sift.press('w');
  await sift.diff.locator('.stacklayer').last().click();
  await expect(sift.brief.locator('h1')).toHaveText('Show the names');
  await expect(approve(sift)).toContainText('60 lines not opened');
});

test('with the critical code of a stack open, a comment goes to the PR its line is in', async ({ sift, page }) => {
  const layers = [
    pull(31, 'Keep the names', [table()], { headRefName: 'names' }),
    pull(
      32,
      'Show the names',
      [
        { ...table(), path: 'src/names.ts' },
        { ...table(), path: 'src/art.bin', patch: null },
      ],
      {
        baseRefName: 'names',
      },
    ),
  ];
  await on(sift);
  await sift.open((w) => {
    for (const l of layers) {
      w.queue.queue.asked.push(l.pr);
      w.queue.briefs[keyOf(l.pr)] = w.queue.briefs['acme/web#11']!;
      w.files[`${keyOf(l.pr)}@${l.pr.headRefOid}`] = l.files;
    }
    w.answers.stack_layers = { base: 'main', layers: layers.map(({ pr }) => ({ pr, behind: 0 })), forks: false };
  });
  await page.locator('#rows .row', { hasText: 'Stack of 2' }).click();
  const part = (n: number) => sift.diff.locator('section', { has: page.locator('.stacklayer', { hasText: `#${n}` }) });
  const box = sift.diff.locator('.card textarea');
  for (const [n, says] of [
    [31, 'Why here?'],
    [32, 'And here?'],
  ] as const) {
    await part(n).locator('.l2 i[data-side="RIGHT"]').first().click();
    await expect(part(n).locator('.card textarea')).toBeFocused();
    await sift.type(says);
  }
  // The whole file, also of one that GitHub gives no text of.
  await part(32).getByRole('button', { name: 'Comment on the whole file src/art.bin' }).click();
  await sift.type('What is it?');
  await expect(box).toHaveCount(3);
  await sift.diff.locator('.dh').click();
  await sift.press('c');
  await sift.type('Nice');
  await expect(part(31).locator('.goes')).toContainText('Goes to #31');
  await expect(sift.diff.locator('.goes')).toBeInViewport();
  // It is still the critical code, and nothing else opened.
  await expect(level(sift, /^Critical/)).toHaveAttribute('aria-pressed', 'true');
  for (const n of [31, 32]) {
    await sift.actions.getByRole('button', { name: `Finish review of #${n}` }).click();
    await expect(sift.dialog('Send your review')).toContainText(`#${n}`);
    await sift.press('c');
    await sift.press('Meta+Enter');
    await sift.wait();
  }
  await expect.poll(() => sift.calls('review')).toHaveLength(2);
  expect(await sift.calls('review')).toMatchObject([
    { pr: { number: 31 }, review: { body: 'Nice', comments: [{ path: 'src/table.ts', body: 'Why here?' }] } },
    {
      pr: { number: 32 },
      review: {
        comments: [{ path: 'src/names.ts', body: 'And here?' }],
        files: [{ path: 'src/art.bin', body: 'What is it?' }],
      },
    },
  ]);
});

for (const theme of ['light', 'dark'] as const)
  test(`in a narrow ${theme} window everything can be read and pressed`, async ({ sift, page }) => {
    await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
    await open(sift);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator('#tabs').getByRole('button', { name: 'Code', exact: true }).click();
    await expect(level(sift, /^Everything/)).toBeInViewport({ ratio: 1 });
    await expect(closed(sift).first()).toBeVisible();
    await expect(approve(sift)).toBeInViewport({ ratio: 1 });
    for (const part of [sift.diff, sift.actions])
      expect(await part.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  });
