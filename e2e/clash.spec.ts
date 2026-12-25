import { expect, test } from './sift';
import type { World } from './world';

const at = (number: number) => ({ owner: 'acme', repo: 'web', number });
const clash = (w: World) => {
  w.clashes = [{ a: at(12), b: at(21), files: ['src/small.ts'] }];
};

test('a clash names the file and which PR goes first', async ({ sift }) => {
  await sift.open(clash);
  await sift.pick('Add a long table');
  const section = sift.brief.getByRole('button', { name: /^Clashes #21/ });
  await section.click();
  await expect(sift.brief.locator('.clash')).toContainText('src/small.ts');
  await expect(sift.brief.locator('.clash')).toContainText('Merge #21 first, because it is approved');
  await sift.brief.getByRole('button', { name: /^My ready change/ }).click();
  await expect(sift.brief.locator('h1')).toHaveText('My ready change');
  await expect(sift.brief).toContainText('Then #12 needs an update');
});

test('a clash is in the way, and only on the PRs it is about', async ({ sift }) => {
  await sift.open(clash);
  await sift.pick('Add a long table');
  const way = sift.brief.getByRole('button', { name: 'Clashes with #21' });
  await expect(way).toBeVisible();
  await sift.pick('Same number elsewhere');
  await expect(way).toHaveCount(0);
  await sift.pick('Add a long table');
  await way.click();
  await expect(sift.brief.locator('h1')).toHaveText('My ready change');
});

test('a clash found while you read arrives by itself, and goes when it is over', async ({ sift }) => {
  await sift.open();
  await sift.pick('Add a long table');
  const section = sift.brief.getByRole('button', { name: /^Clashes/ });
  await expect(section).toHaveCount(0);
  await sift.news((w) => {
    w.clashes = [
      {
        a: { owner: 'acme', repo: 'web', number: 21 },
        b: { owner: 'acme', repo: 'web', number: 12 },
        files: ['src/small.ts'],
      },
    ];
  });
  await expect(section.first()).toBeVisible();
  await sift.news((w) => {
    w.clashes = [];
  });
  await expect(section).toHaveCount(0);
});
