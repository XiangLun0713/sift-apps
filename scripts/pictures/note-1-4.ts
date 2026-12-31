/** The scenes of the release note of 1.4. */
import { hasMoving } from '../../e2e/moving';
import { fault, stack } from './more';
import { cut, rest, row, type Scenes, settings } from './parts';

export const SCENES_14: Scenes = {
  async sand({ open }) {
    const page = await open();
    await row(page);
    return [await cut(page, { x: 0, y: 0, width: 1440, height: 860 }, { left: 40, top: 44 }, 640)];
  },
  /** Three pull requests as one change. A line that a later one writes again is crossed out. */
  async whole({ open }) {
    const page = await open({ change: stack });
    await page.locator('#rows .row', { hasText: 'Stack of 3' }).click();
    await rest(page);
    await page
      .locator('#diff .over')
      .first()
      .evaluate((e) => e.scrollIntoView({ block: 'center' }));
    return [await cut(page, { x: 750, y: 250, width: 690, height: 420 }, { left: 20, top: 44 }, 600)];
  },
  async asks({ open }) {
    const page = await open();
    await row(page);
    await rest(page);
    await page.keyboard.press('a');
    // It fades in by the clock of the browser, which nobody winds on.
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#toast')!).opacity === '1');
    await page.waitForTimeout(500);
    return [await cut(page, { x: 300, y: 560, width: 860, height: 340 }, { left: 40, top: 100 }, 640)];
  },
  async find({ open }) {
    const page = await open();
    await settings(page, 'Appearance');
    await page.getByRole('textbox', { name: 'Find a setting' }).fill('text');
    return [await cut(page, { x: 0, y: 43, width: 860, height: 480 }, { left: 40, top: 44 }, 640)];
  },
  /** One theme with its animation. Its switch stands under the looks. */
  async animate({ open }) {
    const page = await open({ before: (p) => hasMoving(p, ['golden-age', 'dune', 'cyber']), kept: {} });
    await settings(page, 'Appearance');
    return [await cut(page, { x: 300, y: 43, width: 860, height: 700 }, { left: 40, top: 44 }, 640)];
  },
  async fault({ open }) {
    const page = await open({ change: fault });
    await settings(page, 'You as a reviewer');
    await rest(page);
    await page.getByText('Find the fault', { exact: true }).first().click();
    await rest(page);
    await page.getByRole('button', { name: 'Show me' }).click();
    return [await cut(page, { x: 850, y: 43, width: 590, height: 380 }, { left: 40, top: 60 }, 600)];
  },
};
