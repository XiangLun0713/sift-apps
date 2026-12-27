import { far } from './far';
import { test } from './sift';

test('tmp', async ({ sift, page }) => {
  await sift.open(far);
  await sift.pick('Change sign-in');
  await page.waitForTimeout(500);
  const walk = (first: number, by: number, times: number) =>
    page.evaluate(
      async ([first, by, times]) => {
        const pane = document.querySelector('#diff')!;
        const log: string[] = [];
        const step = async (to: number) => {
          const was = pane.scrollTop;
          const from = Date.now();
          const heard = new Promise((then) => pane.addEventListener('scroll', () => then('heard'), { once: true }));
          pane.scrollTop = to;
          const now = pane.scrollTop;
          const how = await Promise.race([heard, new Promise((then) => setTimeout(() => then('LOST'), 700))]);
          const mid = Date.now();
          const n = pane.querySelectorAll('.l2').length;
          const line = [...pane.querySelectorAll('.l2')].find((r) => r.getBoundingClientRect().top > 200);
          log.push(
            `${how} ${was}>${now}>${pane.scrollTop} ${mid - from}ms look ${Date.now() - mid}ms rows ${n} ${line?.id}`,
          );
        };
        await step(first);
        for (let i = 0; i < times; i++) await step(pane.scrollTop + by);
        return log.join('\n');
      },
      [first, by, times] as const,
    );
  process.stdout.write(`${await walk(10_000_000, -700, 12)}\n`);
  process.stdout.write(`${await walk(0, 700, 12)}\n`);
});
