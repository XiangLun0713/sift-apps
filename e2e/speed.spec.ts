import type { Page } from '@playwright/test';
import limits from '../quality/speed.json' with { type: 'json' };
import { type Measured, median, slower, table } from '../scripts/speed';
import { LARGE, large, PLACES, ROWS, small } from './large';
import { expect, Sift, test as base } from './sift';

/** One for each place in the large PR, so the tries of every run go to the same places. */
const TRIES = PLACES;
const COUNTS = 3;
/** A refresh is now and then drawn in two parts, when some of its answers come a moment later. */
const REFRESHES = 8;
/** What is counted when React draws it, by its class. */
const KINDS = { files: 'f', lines: 'l2', 'rows of the list': 'row' };
type Drawn = Record<string, number>;
/** What is done in the page: a press on a row of the list, a key, or a refresh. */
type Act = { row?: string; key?: string; news?: boolean };
/** All the time the page was busy, and the longest stretch of it, in which no key would get an answer. */
type Spent = { busy: number; longest: number };
/** What comes before each try, how often it is timed, and how often it is done once more to count. */
type Way = { before?: Act; tries?: number; more?: number };
type Measure = { counting: boolean; drawn: Drawn; work(act: Act): Promise<Spent> };
declare global {
  interface Window {
    __measure: Measure;
  }
}

/**
 * Runs in the page before Sift. React tells its developer tools about every change to the page, also in the small build,
 * and this listens in their place. An element was drawn when it has new values, also when it looks the same.
 */
function measure(kinds: Record<string, string>) {
  type Fiber = {
    tag: number;
    alternate: Fiber | null;
    child: Fiber | null;
    sibling: Fiber | null;
    memoizedProps: { className?: unknown } | null;
  };
  const ELEMENT = 5;
  const QUIET = 150;
  const start = ({ row, key, news }: Act) => {
    if (key) dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    if (news) window.__fake.fire('changed');
    if (row)
      [...document.querySelectorAll<HTMLElement>('#rows .row')]
        .find((e) => e.querySelector('.t')?.textContent === row)!
        .click();
  };
  const m: Measure = {
    counting: false,
    drawn: {},
    /** Milliseconds, from here until the page had nothing left to do. Waiting is not counted. */
    work: (act) =>
      new Promise((done) => {
        const { port1, port2 } = new MessageChannel();
        const from = performance.now();
        let [last, quiet, busy, longest] = [from, from, 0, 0];
        port1.onmessage = () => {
          const now = performance.now();
          // An idle page comes back here at once, so a gap is work: scripts, layout or paint.
          if (now - last >= 2) {
            busy += now - last;
            longest = Math.max(longest, now - last);
            quiet = now;
          }
          last = now;
          if (now - quiet < QUIET && now - from < 5_000) port2.postMessage(0);
          else done({ busy, longest });
        };
        start(act);
        port2.postMessage(0);
      }),
  };
  const add = (what: string) => {
    m.drawn[what] = (m.drawn[what] ?? 0) + 1;
  };
  const visit = (top: Fiber) => {
    const left = [top];
    for (let now = left.pop(); now; now = left.pop()) {
      const was = now.alternate;
      if (now.tag === ELEMENT && now.memoizedProps !== was?.memoizedProps) {
        add('elements');
        const names = String(now.memoizedProps?.className ?? '').split(' ');
        for (const [what, name] of Object.entries(kinds)) if (names.includes(name)) add(what);
      }
      // The same child as before means that nothing below was drawn.
      if (now.child !== was?.child) for (let c = now.child; c; c = c.sibling) left.push(c);
    }
  };
  Object.assign(window, {
    __measure: m,
    __REACT_DEVTOOLS_GLOBAL_HOOK__: {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: (_: number, root: { current: Fiber }) => {
        if (m.counting) visit(root.current);
      },
    },
  });
}

/** The same work every time, so that a slow machine can be told from a slow Sift. It is in a page of its own, without Sift. */
const fixedWork = (page: Page) =>
  page.evaluate(() => {
    const start = performance.now();
    const list = document.createElement('div');
    for (let i = 0; i < 6_000; i++) {
      const row = document.createElement('p');
      row.append(Object.assign(document.createElement('b'), { textContent: `${i}` }), ` const value${i} = ${i};`);
      list.append(row);
    }
    document.body.append(list);
    const high = list.offsetHeight;
    list.remove();
    return high ? performance.now() - start : 0;
  });

/** The usual `sift` stops the clock, and then nothing takes any time. */
const test = base.extend<{ real: Sift }>({
  real: async ({ page }, use) => {
    const wrong: string[] = [];
    page.on('pageerror', (e) => wrong.push(`${e}\n${e.stack}`));
    page.on('console', (m) => {
      if (m.type() === 'error') wrong.push(m.text());
    });
    await use(new Sift(page));
    expect(wrong, 'errors in the page').toEqual([]);
  },
});

test('speed: Sift draws no more and takes no longer than quality/speed.json allows', async ({ real: sift, page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(measure, KINDS);
  // Three plugins that fill the list, because their words stand on every row.
  await page.addInitScript(() => {
    const names = ['One', 'Two', 'Three'];
    const code = (name: string) => `({ fills: ['list'], run: 0 }) /* says {"all":{"list":["${name}","word"]}} */`;
    sessionStorage.setItem('fake.plugins', JSON.stringify(names.map((name) => ({ name, code: code(name) }))));
    localStorage.setItem('sift.plugins', JSON.stringify(names));
  });
  await sift.open(large);
  await expect(page.locator('#rows .pwords')).toHaveCount(ROWS);
  const other = await page.context().newPage();
  for (let i = 0; i < 3; i++) await fixedWork(other);
  const work = (act: Act, counting = false) =>
    page.evaluate(
      async ([what, count]) => {
        const m = window.__measure;
        Object.assign(m, { counting: count, drawn: {} });
        const spent = await m.work(what);
        m.counting = false;
        return { ...spent, drawn: m.drawn };
      },
      [act, counting] as const,
    );

  const now: Measured = {};
  const spent: string[] = [];
  /** Counting slows the page down, so each action is done some more times for the counts alone. */
  const look = async (name: string, act: Act, { before, tries = TRIES, more = COUNTS }: Way = {}) => {
    const [times, fixed, counts]: [Spent[], number[], Drawn[]] = [[], [], []];
    for (let i = 0; i < tries + more; i++) {
      if (before) await work(before);
      if (i < tries) {
        fixed.push(await fixedWork(other));
        times.push(await work(act));
      } else counts.push((await work(act, true)).drawn);
    }
    // The lowest, because a real slowdown is there every time, and a drawing in two parts is not.
    for (const what of ['elements', ...Object.keys(KINDS)])
      now[`${name}: ${what} drawn`] = Math.min(...counts.map((c) => c[what] ?? 0));
    const [busy, longest] = [times.map((t) => t.busy), times.map((t) => t.longest)];
    now[`${name}: time, against the fixed work`] = median(busy) / median(fixed);
    now[`${name}: longest pause, against the fixed work`] = median(longest) / median(fixed);
    const ms = (all: number[]) => `${Math.round(median(all))} ms (${all.map(Math.round).join(', ')})`;
    spent.push(`${name}: busy ${ms(busy)}, longest pause ${ms(longest)}, fixed work ${ms(fixed)}`);
  };

  const [opening, idle]: [number[], number[]] = [[], []];
  for (let i = 0; i < TRIES; i++) {
    idle.push(await fixedWork(other));
    await page.reload();
    await page.waitForFunction(() => !!document.querySelector('#diff .l2'));
    opening.push(await page.evaluate(() => new Promise<number>((r) => requestAnimationFrame(r))));
  }
  now['Opening Sift: time up to the code, against the fixed work'] = median(opening) / median(idle);
  spent.push(`Opening Sift: ${opening.map(Math.round).join(', ')} ms`);
  await expect(page.locator('#rows .pwords')).toHaveCount(ROWS);
  // Counted more than once, because the news of a sync can fall into one of them and draws all once more.
  await look('Opening the large PR', { row: LARGE }, { before: { row: small(1) }, tries: 3, more: 3 });
  await expect(sift.brief.locator('h1')).toHaveText(LARGE);
  now['The large PR: elements on the page'] = await page.locator('*').count();
  now['The large PR: lines on the page'] = await page.locator('.l2').count();
  // Without these, a count that no longer works would look like a page that draws nothing.
  for (const what of Object.keys(KINDS)) expect(now[`Opening the large PR: ${what} drawn`], what).toBeGreaterThan(0);
  await look('Next place in the large PR', { key: 'ArrowRight' });
  // A key that no longer works would look fast, and so would a refresh that asks for nothing.
  await expect(sift.diff.locator('.pos')).toHaveText(`${((TRIES + COUNTS - 1) % PLACES) + 1} of ${PLACES}`);
  const asked = (await sift.calls('queue')).length;
  await look('Refresh without news', { news: true }, { more: REFRESHES });
  expect((await sift.calls('queue')).length - asked).toBe(TRIES + REFRESHES);
  await work({ row: small(1) });
  await look('Next PR', { key: 'ArrowDown' });
  await expect(sift.brief.locator('h1')).toHaveText(small(1 + TRIES + COUNTS));

  process.stdout.write(`${[...spent, table(now, limits)].join('\n')}\n`);
  expect(slower(now, limits), 'Sift got slower. To run only this: bun run test:ui -g "speed"').toEqual([]);
});
