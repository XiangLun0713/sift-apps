import type { Suggestion } from '../src/api';
import { expect, type Sift, test } from './sift';
import { HEAD, NEXT_HEAD, type World } from './world';

const said = (id: number, over: Partial<Suggestion> = {}): Suggestion => ({
  id,
  door: 'Codex',
  pr: 'acme/web#13',
  commit: HEAD,
  path: 'src/auth/token.ts',
  line: 2,
  quote: 'const t0 = 0;',
  text: 'Should this expire?',
  why: 'Nothing else sets a limit.',
  ...over,
});
const two = (w: World) => {
  w.suggestions = [said(1), said(2, { line: 3, quote: 'const t1 = 1;', text: 'And this one?' })];
};
const row = (sift: Sift) => sift.page.locator('#rows .row', { hasText: 'Codex' });
const group = (sift: Sift) => sift.page.getByRole('button', { name: /^Waiting for your yes/ });
const ai = (sift: Sift, name: string) => sift.brief.getByRole('region', { name: `Let ${name} look into Sift` });
const page = async (sift: Sift) => {
  await sift.settings('Connections');
};

test('what another AI suggests waits in the list, and only what you keep is posted', async ({ sift }) => {
  await sift.open(two);
  await expect(row(sift)).toContainText('2 comments');
  await row(sift).click();
  await expect(sift.brief).toContainText('Suggested by Codex');
  await expect(sift.brief).toContainText('Should this expire?');
  await expect(sift.diff).toContainText('const t1 = 1;');
  await sift.press('y');
  await expect(row(sift)).toContainText('1 comment');
  await sift.press('x');
  await expect(group(sift)).toHaveCount(0);
  // It goes on to the PR, with the kept comment as one of yours.
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(sift.brief).toContainText('1 to post');
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.actions).toContainText('1 comment');
  await sift.send();
  await sift.wait();
  const [sent] = await sift.calls('review');
  expect(sent).toMatchObject({
    review: {
      event: 'COMMENT',
      commit: HEAD,
      comments: [{ path: 'src/auth/token.ts', line: 2, side: 'RIGHT', body: 'Should this expire?' }],
    },
  });
});

test('until you keep something, a suggestion changes nothing about the PR', async ({ sift }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await expect(sift.actions.getByRole('button', { name: /^Approve/ })).toBeVisible();
  await expect(sift.brief).not.toContainText('Should this expire?');
  await row(sift).click();
  for (const key of ['a', 'c', 'd', 'Meta+Enter']) await sift.press(key);
  await sift.wait();
  for (const c of ['review', 'draft_review', 'save_draft', 'decide_suggestion'])
    expect(await sift.calls(c)).toEqual([]);
});

test('a held key decides about one comment only', async ({ sift, page }) => {
  await sift.open(two);
  await row(sift).click();
  for (let i = 0; i < 4; i++) await page.keyboard.down('x');
  await page.keyboard.up('x');
  await expect(row(sift)).toContainText('1 comment');
  expect(await sift.calls('decide_suggestion')).toEqual([{ id: 1, keep: false }]);
});

test('a comment on older code can only be dropped', async ({ sift }) => {
  await sift.open(two);
  await row(sift).click();
  await sift.page.evaluate((head) => {
    const { world } = window.__fake;
    for (const pr of world.queue.queue.asked) if (pr.number === 13) pr.headRefOid = head;
    window.__fake.fire('changed');
  }, NEXT_HEAD);
  await expect(sift.brief).toContainText('The author pushed after this was written');
  await expect(sift.actions.getByRole('button', { name: /^Keep/ })).toBeDisabled();
  await sift.press('y');
  expect(await sift.calls('decide_suggestion')).toEqual([]);
  await sift.press('x');
  await expect(row(sift)).toContainText('1 comment');
});

test('a new suggestion comes in while Sift is open', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await expect(group(sift)).toHaveCount(0);
  await page.evaluate((s) => {
    window.__fake.world.suggestions = [s];
    window.__fake.fire('suggested');
  }, said(1));
  await expect(row(sift)).toContainText('1 comment');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
});

test('an AI that asks for a yes gets your answer, and Sift does nothing else with it', async ({ sift }) => {
  await sift.open((w) => {
    const ask = (id: number, exactly: string) => ({
      id,
      door: 'Codex',
      what: `Install package ${id}`,
      exactly,
      why: 'It pads.',
    });
    w.permissions = [ask(1, 'bun add left'), ask(2, '')];
  });
  const asking = (n: number) => sift.page.locator('#rows .row', { hasText: `Install package ${n}` });
  await asking(1).click();
  await expect(sift.brief).toContainText('bun add left');
  for (const key of ['a', 'Meta+Enter']) await sift.press(key);
  expect(await sift.calls('answer_permission')).toEqual([]);
  await sift.press('y');
  await expect(asking(1)).toHaveCount(0);
  // A second press must not answer the next question, which nobody has read yet.
  await sift.press('y');
  await asking(2).click();
  await sift.actions.getByRole('button', { name: /^Refuse/ }).click();
  await expect(group(sift)).toHaveCount(0);
  expect(await sift.calls('answer_permission')).toEqual([
    { id: 1, yes: true },
    { id: 2, yes: false },
  ]);
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('every AI is off until you let it in, by name and organisation', async ({ sift, page: p }) => {
  await sift.open();
  await page(sift);
  for (const name of ['Claude', 'Codex', 'Gemini', 'Grok'])
    await sift.brief.locator('details.conn > summary', { hasText: name }).click();
  for (const name of ['Claude Code', 'Codex', 'Gemini CLI', 'Grok']) {
    await sift.brief.getByText(`Let ${name} look into Sift`).click();
    await expect(ai(sift, name)).toContainText('Off');
    await expect(ai(sift, name).getByRole('checkbox', { checked: true })).toHaveCount(0);
  }
  await expect(ai(sift, 'Codex')).toContainText('ask what changed since it last looked');
  await expect(sift.brief).not.toContainText('mcp add');
  await ai(sift, 'Codex').getByRole('checkbox', { name: 'Codex may read acme' }).click();
  await expect(ai(sift, 'Codex')).toContainText(
    'codex mcp add sift -- /Applications/Sift.app/Contents/MacOS/sift --mcp key-of-Codex',
  );
  await expect(sift.brief).not.toContainText('claude mcp add');
  await expect(ai(sift, 'Codex')).toContainText('OpenAI');
  await expect(ai(sift, 'Codex').getByRole('checkbox', { name: 'Codex gets the code too' })).not.toBeChecked();
  expect(await sift.calls('save_door')).toEqual([{ name: 'Codex', owners: ['acme'], code: false }]);
  // To let it look in is not to connect it, so Sift still asks it nothing.
  expect(await sift.calls('save_settings')).toEqual([]);
  await sift.brief.locator('details[data-setting="Another AI"] > summary').click();
  await p.getByRole('textbox', { name: 'Name of another AI' }).fill('Zed');
  await sift.press('Enter');
  const zed = sift.brief.getByRole('region', { name: 'Zed', exact: true });
  await expect(zed).toContainText('Off');
  await zed.locator('summary').click();
  await zed.getByRole('button', { name: 'Remove Zed' }).click();
  await expect(zed).toHaveCount(0);
});
