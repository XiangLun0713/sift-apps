import { open } from './far';
import { expect, test } from './sift';

test('a jump draws what is in view, and then the lines one screen ahead without moving it', async ({ sift, page }) => {
  await open(sift);
  /** How many places without lines are in view and within a screen of it, and the line that you read. */
  const look = (to?: number) =>
    page.evaluate(async (top) => {
      const pane = document.querySelector('#diff')!;
      const log: string[] = [];
      if (top !== undefined) {
        const raf = window.requestAnimationFrame;
        window.requestAnimationFrame = (f) =>
          raf((x) => {
            log.push(`frame@${Math.round(pane.scrollTop)}`);
            f(x);
          });
        pane.addEventListener('scroll', () => log.push('scroll'), { once: true });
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
      return { inView: blank(0), near: blank(box.height), words: line.children[3]!.textContent, at, log };
    }, to);
  const first = await look(30_000);
  process.stdout.write(`LOG ${first.near} ${first.log.join(' | ')}\n`);
  expect(first.inView).toBe(0);
  expect(first.near).toBeGreaterThan(0);
  await page.clock.runFor(1_000);
  const then = await look();
  expect(then.near).toBe(0);
  expect(then.words).toBe(first.words);
  expect(Math.abs(then.at - first.at)).toBeLessThan(2);
});
