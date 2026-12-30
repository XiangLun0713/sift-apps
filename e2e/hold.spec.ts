import { expect, type Sift, test } from './sift';

const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
const sent = async (sift: Sift) => {
  await sift.wait();
  return (await sift.calls('review')).map((c) => (c.pr as { number: number }).number);
};

test('a high risk takes a hold of a second and a half, and letting go early approves nothing', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.hold('a', 900);
  await expect(sift.toast).toContainText('Hold A to approve. The risk is high.');
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 1_500);
  await expect(sift.toast).toContainText('Undo');
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('a medium risk takes less, and a low one only a tap', async ({ sift }) => {
  await sift.open();
  await sift.pick('Same number elsewhere');
  await sift.hold('a', 200);
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 700);
  await expect.poll(() => sent(sift)).toEqual([12]);
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await expect.poll(() => sent(sift)).toEqual([12, 11]);
});

test('the button is held with the mouse, and letting go is no click on the next PR', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  // A click is no hold: it asks.
  await approve(sift).click();
  await expect(sift.dialog('Approve')).toBeVisible();
  expect(await sent(sift)).toEqual([]);
  await sift.press('Escape');
  await approve(sift).hover();
  await page.mouse.down();
  await expect(approve(sift)).toHaveClass(/filling/);
  await page.clock.runFor(1_500);
  await expect(sift.brief.locator('h1')).not.toHaveText('Change sign-in');
  await page.mouse.up();
  await expect.poll(() => sent(sift)).toEqual([13]);
  // Here the next PR needs only a click, so the mouse coming up could be taken for one.
  await sift.pick('Same number elsewhere');
  await sift.news((w) => {
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.number === 11 || p.repository.owner.login === 'globex');
  });
  await expect(page.locator('#rows .row')).toHaveCount(2);
  await approve(sift).hover();
  await page.mouse.down();
  await page.clock.runFor(700);
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await page.mouse.up();
  await expect.poll(() => sent(sift)).toEqual([13, 12]);
  await expect(approve(sift)).toBeVisible();
});

test('the button is held with the keyboard too', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await approve(sift).focus();
  await sift.press('Enter');
  await expect(sift.dialog('Approve')).toBeVisible();
  expect(await sent(sift)).toEqual([]);
  await sift.press('Escape');
  await expect(approve(sift)).toBeFocused();
  await sift.hold('Enter', 1_500);
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('another key, another PR or a sheet ends the hold', async ({ sift, page }) => {
  await sift.open();
  for (const other of ['ArrowDown', '?', 'Meta']) {
    await sift.pick('Change sign-in');
    await page.keyboard.down('a');
    await page.clock.runFor(1_000);
    await sift.press(other);
    await page.clock.runFor(1_000);
    await page.keyboard.up('a');
    expect(await sent(sift)).toEqual([]);
    await sift.press('Escape');
  }
});

/** Leaves one comment on a high-risk PR, and picks Approve in the sheet that sends it. */
async function draftApproval(sift: Sift) {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('fine by me');
  await sift.press('Meta+Enter');
  await sift.press('a');
}
const door = (sift: Sift) => sift.dialog('Send your review');
const yes = (sift: Sift) => door(sift).getByRole('button', { name: /^Approve, 1 comment/ });

test('a draft that approves takes the same hold on the button that sends it', async ({ sift, page }) => {
  await draftApproval(sift);
  await yes(sift).click();
  await expect(sift.dialog('Approve')).toContainText('with 1 comment');
  expect(await sent(sift)).toEqual([]);
  await sift.press('Escape');
  await sift.press('Meta+Enter');
  await yes(sift).hover();
  await page.mouse.down();
  await page.clock.runFor(1_500);
  await page.mouse.up();
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('a double-click where the question opens under the mouse is no answer to it', async ({ sift, page }) => {
  await draftApproval(sift);
  await yes(sift).click();
  const answer = sift.dialog('Approve').getByRole('button', { name: /^Approve/ });
  const at = (await answer.boundingBox())!;
  // The rest of a double-click, when that button came under the mouse with the first half.
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await sift.wait();
  expect(await sent(sift)).toEqual([]);
  await answer.click();
  await sift.wait();
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('⌘⏎ on a draft that approves asks first, and only a second press answers', async ({ sift, page }) => {
  await draftApproval(sift);
  await page.keyboard.down('Meta');
  // A key that is down already is sent again and again while it is held.
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.clock.runFor(3_000);
  await expect(sift.dialog('Approve')).toContainText('Approve this high-risk PR?');
  expect(await sent(sift)).toEqual([]);
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.up('Meta');
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('a draft with another verdict needs no hold', async ({ sift }) => {
  await draftApproval(sift);
  await sift.press('c');
  await sift.press('Meta+Enter');
  await expect.poll(() => sent(sift)).toEqual([13]);
});

const fromSearch = async (sift: Sift, name: string) => {
  await sift.press('Meta+k');
  await sift.type(name);
  await sift.press('Enter');
};

test('without holding, ⌘K asks once more and ⌘⏎ approves', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await fromSearch(sift, 'Approve');
  const ask = sift.dialog('Approve');
  await expect(ask).toContainText('Approve this high-risk PR?');
  await expect(ask).toContainText('Change sign-in');
  await sift.press('Escape');
  await expect(ask).toHaveCount(0);
  expect(await sent(sift)).toEqual([]);
  await fromSearch(sift, 'Approve');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Undo');
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('⌘K asks the same about a draft that approves', async ({ sift }) => {
  await draftApproval(sift);
  await sift.press('Escape');
  await fromSearch(sift, 'Finish the review');
  await yes(sift).click();
  await expect(sift.dialog('Approve')).toContainText('with 1 comment');
  await sift
    .dialog('Approve')
    .getByRole('button', { name: /^Approve/ })
    .click();
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('the question goes away when the author pushes or another PR opens', async ({ sift }) => {
  await sift.open();
  const ask = sift.dialog('Approve');
  await sift.pick('Change sign-in');
  await fromSearch(sift, 'Approve');
  await expect(ask).toBeVisible();
  await sift.news((w) => {
    w.queue.queue.asked.find((p) => p.number === 13)!.headRefOid = 'b'.repeat(40);
  });
  await expect(ask).toHaveCount(0);
  await fromSearch(sift, 'Approve');
  await expect(ask).toBeVisible();
  await sift.news((w) => {
    w.status.opened = { owner: 'acme', repo: 'web', number: 12 };
    w.status.opens = 1;
  });
  await expect(ask).toHaveCount(0);
  await sift.press('Meta+Enter');
  expect(await sent(sift)).toEqual([]);
});

/** Two PRs in the list, which both need only a tap. */
async function twoSmall(sift: Sift) {
  await sift.open((w) => {
    const [one] = w.queue.queue.asked.filter((p) => p.number === 11);
    const two = { ...structuredClone(one!), number: 21, title: 'Tidy more docs', url: `${one!.url}1` };
    w.queue.queue.asked = [one!, two];
    const files = Object.entries(w.files).find(([k]) => k.includes('#11@'))!;
    w.files[files[0].replace('#11@', '#21@')] = files[1];
    const brief = Object.entries(w.queue.briefs).find(([k]) => k.endsWith('#11'));
    if (brief) w.queue.briefs[brief[0].replace('#11', '#21')] = brief[1];
  });
  await sift.pick('Tidy the docs');
}
test('the second A of a double press does not touch the verdict you picked on the next PR', async ({ sift }) => {
  await twoSmall(sift);
  const verdict = sift.dialog('Send your review').getByRole('radio', { name: 'Request changes' });
  await sift.pick('Tidy more docs');
  await sift.press('c');
  await sift.type('Not like this');
  await sift.press('Meta+Enter');
  await sift.press('r');
  await sift.press('Escape');
  await sift.press('Escape');
  await sift.pick('Tidy the docs');
  await sift.allSeen();
  await sift.press('a');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy more docs');
  await sift.press('a');
  await sift.wait();
  await sift.press('Meta+Enter');
  await expect(verdict).toBeChecked();
});

const twice: [string, (sift: Sift) => Promise<void>][] = [
  ['a double-click', (sift) => approve(sift).dblclick()],
  [
    'A pressed twice',
    async (sift) => {
      await sift.press('a');
      await expect(sift.brief.locator('h1')).toHaveText('Tidy more docs');
      await sift.press('a');
    },
  ],
  [
    'Enter pressed twice on the button',
    async (sift) => {
      await approve(sift).focus();
      await sift.press('Enter');
      await expect(sift.brief.locator('h1')).toHaveText('Tidy more docs');
      await approve(sift).focus();
      await sift.press('Enter');
    },
  ],
];
for (const [name, press] of twice)
  test(`${name} approves one PR, and the next one takes a press of its own`, async ({ sift }) => {
    await twoSmall(sift);
    await press(sift);
    await expect(sift.toast).toContainText('Approving web #11');
    await expect(sift.brief.locator('h1')).toHaveText('Tidy more docs');
    await expect.poll(() => sent(sift)).toEqual([11]);
    await approve(sift).click();
    await expect.poll(() => sent(sift)).toEqual([11, 21]);
  });
