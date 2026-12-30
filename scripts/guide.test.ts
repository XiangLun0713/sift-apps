import { expect, test } from 'bun:test';
import { FEATURES } from '../src/features';
import CARDS from '../src/help/cards.json';
import { cards, FIRST, guide, known } from './guide';

const CODE = {
  path: 'src/nap/index.ts',
  text: `const ID = 'nap';
export const nap = feature<State & { more: More }>({
  id: ID,
  sections: () => [{ id: 'bed', title: 'Bed' }],
  pages: () => [{ id: 'times', name: 'Times', group: 'Extras' }],
});`,
};
const text = (change: Record<string, string> = {}, body = 'When you are tired.\n\n1. Press [snooze].\n2. Sleep.\n') => {
  const fields = {
    id: 'nap',
    title: 'Take a nap',
    group: 'Review',
    place: 'nap/bed',
    keys: '[snooze]',
    needs: '[]',
    words: '[]',
  };
  const lines = Object.entries({ ...fields, ...change }).map(([k, v]) => `${k}: ${v}`);
  return `---\n${lines.join('\n')}\n---\n${body}`;
};
const card = (t: string, id = 'nap') => ({ path: `guide/${id}.md`, text: t });
const wrong = (t: string) => cards([CODE, card(t)], {}, {}).wrong;

test('a good card reaches the app in parts, with the names of its keys', () => {
  const { all, wrong } = cards([CODE, card(text({ words: '[siesta]' })), card('How to', 'README')], {}, {});
  expect(all).toEqual([
    {
      id: 'nap',
      title: 'Take a nap',
      group: 'Review',
      place: 'nap/bed',
      keys: ['snooze'],
      needs: [],
      words: ['siesta'],
      when: 'When you are tired.',
      steps: ['Press [snooze].', 'Sleep.'],
    },
  ]);
  expect(wrong).toHaveLength(0);
});

test('a card can only go to a place, and name a key, that the code has', () => {
  expect(wrong(text({ place: 'page:nap/times' }))).toEqual([]);
  expect(wrong(text({ place: 'none' }))).toEqual([]);
  expect(wrong(text({ place: 'find:snooze' }))).toEqual([]);
  expect(wrong(text({ place: 'find:Times' }))).toEqual([]);
  expect(wrong(text({ place: 'find:Attic' }))[0]).toContain('names the place find:Attic');
  expect(wrong(text({ place: 'nap/attic' }))[0]).toContain('names the place nap/attic');
  expect(wrong(text({ keys: '[snooze, doze]' }))[0]).toContain('names the key doze');
  expect(wrong(text({ keys: '[]' }))[0]).toContain('writes [snooze], which is not in its keys');
});

test('what a card has in bold stands on the screen', () => {
  const says = (name: string) => wrong(text({}, `When.\n\n1. Press [snooze] in **${name}**.\n`));
  expect(says('Bed')).toEqual([]);
  expect(says('Sofa')).toEqual(['guide/nap.md says “Sofa”, which no part of the screen has']);
});

test('a card is short and plain', () => {
  const says = (body: string) => wrong(text({ keys: '[]' }, body));
  expect(says(`When ${'very '.repeat(90)}tired.\n\n1. Sleep.\n`)[0]).toContain('90 is the most');
  expect(says('When.\n\n1. A.\n2. B.\n3. C.\n4. D.\n5. E.\n')[0]).toContain('more than 4 steps');
  expect(says('When.\n\n1. A.\n3. B.\n')[0]).toContain('numbered from 1');
  expect(says('When.\n')[0]).toContain('no steps');
  for (const no of ['Look at https://example.com.', '![A bed](bed.png).', 'Sleep now!', 'As #12 did.'])
    expect(says(`When.\n\n1. ${no}\n`).join()).toContain('holds a link');
  expect(wrong(text({ title: 'Take a nap.' }))[0]).toContain('needs a title');
  expect(wrong(text({ group: 'Rest' }))[0]).toContain('needs a group');
  expect(wrong(text({ why: 'tired' }))[0]).toContain('has "why"');
  expect(wrong('Take a nap.')[0]).toContain('has no fields');
});

test('a card has a few more words to find it by, which it does not say itself', () => {
  expect(wrong(text({ words: '[siesta, forty winks, snooze]' }))).toEqual([]);
  expect(wrong(text({ words: 'siesta' }))[0]).toContain('needs a list in "words"');
  expect(wrong(text({ words: '[a1, b1, c1, d1, e1, f1, g1]' }))[0]).toContain('more than 6 words');
  expect(wrong(text({ words: '[siesta, siesta]' }))[0]).toContain('the same word twice');
  expect(wrong(text({ words: '[Siesta]' }))[0]).toContain('needs small letters');
  expect(wrong(text({ words: '[tired]' }))[0]).toContain('says already');
});

test('a card needs only cards that are there, and never itself', () => {
  expect(wrong(text({ needs: '[bed]' }))).toEqual(['guide/nap.md needs bed, which is not a card']);
  const bed = card(text({ id: 'bed', needs: '[nap]' }), 'bed');
  expect(cards([CODE, card(text({ needs: '[bed]' })), bed], {}, {}).wrong).toEqual([
    'guide/nap.md needs itself, by way of other cards',
    'guide/bed.md needs itself, by way of other cards',
  ]);
});

test('each feature has a card, or a reason why not', () => {
  expect(cards([CODE], {}, {}).wrong[0]).toContain('The feature nap has no card');
  expect(cards([CODE], { nap: 'Nobody sees it.' }, {}).wrong).toEqual([]);
  const other = card(text({ id: 'rest', place: 'none' }), 'rest');
  expect(cards([CODE, other], {}, {}).wrong[0]).toContain('The feature nap has no card');
  expect(cards([CODE, other], {}, { nap: 'rest' }).wrong).toEqual([]);
  expect(cards([CODE, card(text())], {}, { nap: 'rest' }).wrong[0]).toContain('no longer belongs');
  expect(cards([CODE, card(text())], { nap: 'Nobody sees it.' }, {}).wrong[0]).toContain('no longer belongs');
});

test('the file for the app must say what the cards say', () => {
  const made = { path: 'src/help/cards.json', text: '[]' };
  expect(guide([CODE, card(text()), made], {}, {})[0]).toContain('Run: bun run guide');
});

test('the script finds every feature that Sift has', async () => {
  const paths = [...new Bun.Glob('src/**/*.{ts,tsx}').scanSync()];
  const files = await Promise.all(paths.map(async (path) => ({ path, text: await Bun.file(path).text() })));
  expect(known(files).features.toSorted()).toEqual(FEATURES.map((f) => f.id).toSorted());
});

test('what you meet first stands first, and a card comes after those it needs', () => {
  const [bed, more] = [card(text({ id: 'bed', needs: '[tidy]' }), 'bed'), card(text({ id: 'tidy' }), 'tidy')];
  const undo = card(text({ id: 'undo' }), 'undo');
  expect(cards([CODE, bed, more, undo], {}, {}).all.map((c) => c.id)).toEqual(['undo', 'tidy', 'bed']);
  const ids = CARDS.map((c) => c.id);
  expect(FIRST.filter((id) => !ids.includes(id))).toEqual([]);
  expect(ids[0]).toBe('sign-in');
});
