import { ROOMS } from '../src/shell/rooms';
import type { Sift } from './sift';
import type { World } from './world';

/** Called at each place. `within` is the part of the window that is new there. */
type Look = (at: string, within?: string) => Promise<void>;
/** A way through Sift: how many places it has at least, and how to get to each. */
type Way = { least: number; go(sift: Sift, look: Look): Promise<void> };

const ask = (line: number, question: string) => ({
  ...{ path: 'src/auth/token.ts', line, lines: 1, question },
  ...{ why: 'The check on the date is gone.', comment: question },
});
const asks = (w: World) => {
  w.questions.all = [ask(2, 'What happens when tokens never expire?'), ask(4, 'Is three enough?')];
};
async function sheet(sift: Sift, look: Look, key: string, at: string) {
  await sift.press(key);
  await sift.page.getByRole('dialog').first().waitFor();
  await look(at, 'dialog');
  await sift.press('Escape');
  await sift.page.getByRole('dialog').first().waitFor({ state: 'detached' });
}

/** Settings in two parts, because WebKit on a shared machine needs close to a test's 20 seconds for all of them. */
const settings = (from: number, to: number, least: number): Way => ({
  least,
  async go(sift, look) {
    await sift.open();
    await sift.press('Meta+,');
    for (const { name } of ROOMS.slice(from, to)) {
      const room = sift.room(name);
      // Two of them show only when there is something to start or to report.
      if (!(await room.count())) continue;
      await room.click();
      await look(name);
      const tabs = sift.brief.getByRole('navigation', { name: 'Pages here' }).getByRole('button');
      for (let i = 1; i < (await tabs.count()); i++) {
        await tabs.nth(i).click();
        await look(`${name}, ${await tabs.nth(i).textContent()}`);
      }
    }
  },
});

/**
 * The places where people spend their time. The checks of `eye.spec.ts` look at each, and `bun run look` takes a picture
 * of it. A new main screen goes in here. A page of settings is found by itself.
 */
export const WAYS: Record<string, Way> = {
  'a review': {
    least: 8,
    async go(sift, look) {
      await sift.start(asks);
      await sift.pick('Change sign-in');
      await sift.brief.getByRole('button', { name: /^Let it go/ }).waitFor();
      await look('a question');
      await sift.title.click();
      await look('the menu over the list', '#lhead .pop');
      await sift.press('Escape');
      await sheet(sift, look, '?', 'the help');
      await sheet(sift, look, 'Meta+k', 'the search');
      await sheet(sift, look, 'l', 'the layouts');
      await sift.press('y');
      await look('the second question');
      await sift.press('x');
      await look('the end');
      await sheet(sift, look, 'Meta+Enter', 'sending a review');
    },
  },
  'everything on screen': {
    least: 4,
    async go(sift, look) {
      await sift.open(asks);
      await sift.pick('Change sign-in');
      await look('every tool');
      await sift.press('c');
      await sift.type('Why three?');
      await look('writing a comment');
      await sift.press('Escape');
      await sift.pick('Tidy the docs');
      await sift.look();
      await sift.press('a');
      await sift.wait();
      await look('after an approval');
      await sift.yours();
      await look('your own PRs');
    },
  },
  'the first settings': settings(0, 9, 11),
  'the last settings': settings(9, ROOMS.length, 7),
};
