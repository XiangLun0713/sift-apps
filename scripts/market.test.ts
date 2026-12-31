import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromIssue, toIssue } from '../src/market/issue';
import type { Raw } from '../src/market/item';
import { answer, type Change, type Hub, LABEL, look, type Said, type Shelf, type Told } from './market';

const PLUGIN = '(pr) => [{ big: pr.files.length }]';
const SVG = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8">${inside}</svg>`;
const item = (files: Record<string, string | undefined> = {}, said: Record<string, unknown> = {}): Raw => {
  const json = JSON.stringify({ name: 'How many', line: 'Counts files.', owner: 'robin', icon: '🧮', ...said });
  const all = { 'item.json': json, 'about.md': 'It counts.\n', 'plugin.ts': `${PLUGIN}\n`, ...files };
  const there = Object.entries(all).filter((e): e is [string, string] => e[1] !== undefined);
  return { kind: 'plugins', folder: 'how-many', files: Object.fromEntries(there) };
};
const opened = (raw: Raw, by = 'robin'): Told => ({
  action: 'opened',
  issue: { number: 12, ...toIssue(raw), user: { login: by } },
  sender: { login: by },
});
const labeled = (told: Told, by = 'kim'): Told => ({
  ...told,
  action: 'labeled',
  label: { name: LABEL },
  sender: { login: by },
});
const edit = (told: Told, change: (body: string) => string): Told => ({
  ...told,
  action: 'edited',
  issue: { ...told.issue, body: change(told.issue.body!) },
});
const empty: Shelf = () => null;

/** A GitHub where `kim` can write and nobody else. */
function hub(may = true) {
  const comments: Said[] = [];
  const did = { off: 0, proposed: [] as Change[] };
  const it: Hub = {
    comments: async () => structuredClone(comments),
    comment: async (_, text, id) => {
      const old = comments.find((c) => c.id === id);
      if (old) old.text = text;
      else comments.push({ id: comments.length + 1, by: 'github-actions[bot]', text });
    },
    takeLabelOff: async () => void did.off++,
    access: async (login) => (login === 'kim' ? 'write' : 'read'),
    propose: async (change) => {
      if (!may) return null;
      did.proposed.push(change);
      return 'https://example.com/pull/13';
    },
  };
  return { it, comments, did, last: () => comments.at(-1)!.text };
}
const faults = (told: Told, shelf = empty) => look(told, shelf).faults.join('\n');

test('a theme that Sift 1.3 sends in is read, although it calls it a look', () => {
  const raw: Raw = { ...item({ 'plugin.ts': undefined, 'code.txt': 'theme1-x\n' }), kind: 'themes' };
  const old = toIssue(raw, 'look');
  expect(old.title).toBe('Marketplace: look How many');
  expect(fromIssue(old, 'robin')).toMatchObject({ raw: { kind: 'themes', folder: 'how-many' }, faults: [] });
  expect(fromIssue({ ...old, title: 'Marketplace: theme How many' }, 'robin').faults).toHaveLength(1);
});
test('what Sift writes is read back as it was, with the owner that GitHub names', () => {
  const about = 'Look:\n\n````ts\nconst a = `x`;\n```\nstill inside\n````\n\n**plugin.ts**\n\n```ts\n() => []\n```\n';
  const raw = item({ 'about.md': about, 'icon.svg': `${SVG('<path d="M0 0h8"/>')}\n` }, { icon: undefined });
  const issue = toIssue(raw);
  expect(issue.body).not.toContain('robin');
  expect(issue.body).toContain('\n`````markdown\n');
  const read = fromIssue({ ...issue, body: issue.body.replaceAll('\n', '\r\n') }, 'Robin').raw!;
  expect(read.files['about.md']).toBe(about);
  expect(read.files['plugin.ts']).toBe(`${PLUGIN}\n`);
  expect(JSON.parse(read.files['item.json']!)).toEqual({ name: 'How many', line: 'Counts files.', owner: 'Robin' });
  expect(faults(opened(raw))).toBe('');
});

test('a text that is not as Sift writes it is refused, so nothing hides in it', () => {
  const told = opened(item());
  for (const [change, says] of [
    [(b: string) => b.replace('Sift wrote', 'I wrote'), 'first line'],
    [(b: string) => `${b}\n\n<!--\n\n**icon.svg**\n\n\`\`\`xml\nx\n\`\`\`\n-->`, 'name of a file'],
    [(b: string) => `${b}\n\n**about.md**\n\n\`\`\`markdown\nx\n\`\`\``, 'there twice'],
    [(b: string) => b.replace('**about.md**\n', '**about.md**\n<b hidden>'), 'not as Sift writes it'],
    [(b: string) => b.slice(0, -4), 'nothing ends'],
    [(b: string) => b.replace('"name": "How many"', '"name": "How few"'), 'The title should be'],
    [(b: string) => b.replace('"icon"', '"owner": "kim",\n  "icon"'), 'names an owner'],
    [() => '', 'first line'],
  ] as const)
    expect(faults(edit(told, change))).toContain(says);
});

test('form, size, names and types are checked, and the line is named', () => {
  for (const [raw, says] of [
    [item({ 'about.md': 'x'.repeat(41 << 10) }), 'over 40 KB'],
    [item({ 'plugin.ts': '(pr) => [\n  { big: pr.nothing }]' }), 'plugin.ts, line 2'],
    [
      item({ 'plugin.ts': '(pr) => [\n    { big: pr.files.length }]' }),
      'plugin.ts, line 2: this is not as Sift formats it',
    ],
    [item({ 'plugin.ts': 'import x from "y";' }), 'plugin.ts, line 1'],
    [item({}, { stars: 9 }), '“stars”'],
    [item({}, { line: '' }), 'one line'],
  ] as const)
    expect(faults(opened(raw))).toContain(says);
});

test('each kind of drawing that could do something is refused', () => {
  for (const inside of [
    '<script>alert(1)</script>',
    '<path d="M0 0" onclick="alert(1)"/>',
    '<a href="https://example.com"><path d="M0 0"/></a>',
    '<image href="https://example.com/spy.png"/>',
    '<foreignObject><b>x</b></foreignObject>',
    '<style>@import "https://example.com/a.css"</style>',
  ])
    expect(faults(opened(item({ 'icon.svg': SVG(inside) }, { icon: undefined }))), inside).toContain('The icon has');
  expect(faults(opened(item({ 'icon.svg': SVG(' '.repeat(4096)) }, { icon: undefined })))).toContain('over 4 KB');
});

test('an item belongs to who sent it in first', () => {
  const shelf: Shelf = (kind, folder) => (kind === 'plugins' && folder === 'how-many' ? item().files : null);
  expect(faults(opened(item(), 'lee'), shelf)).toContain('by someone else');
  expect(faults(opened(item(), 'ROBIN'), shelf)).toBe('');
  // One that nobody can read belongs to nobody, so nobody takes its place.
  expect(faults(opened(item()), () => ({ 'item.json': '{' }))).toContain('by someone else');
});

test('one comment is kept up to date, and a change takes the label off', async () => {
  const { it, comments, did, last } = hub();
  const told = opened(item({ 'plugin.ts': '@kim `x` <b>' }));
  await answer(told, it, empty);
  expect(last()).toContain('not ready yet');
  expect(last().split('```')[1]).toStartWith('text\nplugin.ts, line 1');
  await answer(
    edit(told, () => toIssue(item()).body),
    it,
    empty,
  );
  expect(comments).toHaveLength(1);
  expect(last()).toContain('This is ready');
  expect(did.off).toBe(2);
});

test('an issue that is about something else is left alone, until it was one of these', async () => {
  const { it, comments, last } = hub();
  const told = opened(item());
  const other = { ...told, issue: { ...told.issue, title: 'It does not start' } };
  await answer(other, it, empty);
  expect(comments).toEqual([]);
  await answer(told, it, empty);
  await answer({ ...other, action: 'edited' }, it, empty);
  expect(last()).toContain('The title should be');
});

test('the label takes in exactly what was checked', async () => {
  const { it, did, last } = hub();
  const told = opened(item());
  await answer(told, it, empty);
  await answer(labeled(told), it, empty);
  const [change] = did.proposed;
  expect(change).toMatchObject({ branch: 'market/issue-12', folder: 'marketplace/plugins/how-many' });
  expect(change!.files['plugin.ts']).toBe(`${PLUGIN}\n`);
  expect(change!.body).toContain(PLUGIN);
  expect(change!.body).toContain('Approve workflows to run');
  expect(last()).toContain('Taken in with https://example.com/pull/13');
});

test('the label of someone without access, or on another text, takes in nothing', async () => {
  const { it, did, last } = hub();
  const told = opened(item());
  // Before any check, and after one.
  await answer(labeled(told), it, empty);
  expect(last()).toContain('not the one that was checked last');
  await answer(told, it, empty);
  const before = did.off;
  await answer(labeled(told, 'robin'), it, empty);
  expect(last()).toContain('Only someone who can write');
  expect(did.off).toBe(before + 1);
  // The text changed, and the check of it has not run yet.
  await answer(labeled(edit(told, (b) => b.replace('It counts.', 'It counts twice.'))), it, empty);
  expect(last()).toContain('not the one that was checked last');
  // A comment that someone else wrote to look like it does not count.
  const other = hub();
  other.comments.push({ id: 1, by: 'robin', text: last() });
  await answer(labeled(told), other.it, empty);
  expect([...did.proposed, ...other.did.proposed]).toEqual([]);
  // Another label means nothing.
  await answer({ ...labeled(told), label: { name: 'bug' } }, it, empty);
  expect(did.proposed).toEqual([]);
});

test('a faulty item is not taken in by the label, and a missing setting is named', async () => {
  const faulty = hub();
  const wrong = opened(item({ 'plugin.ts': 'nothing' }));
  await answer(wrong, faulty.it, empty);
  await answer(labeled(wrong), faulty.it, empty);
  expect(faulty.did.proposed).toEqual([]);
  expect(faulty.last()).toContain('Nothing was taken in');
  const { it, last } = hub(false);
  const told = opened(item());
  await answer(told, it, empty);
  await answer(labeled(told), it, empty);
  expect(last()).toContain('Allow GitHub Actions to create and approve pull requests');
});

test('the workflow never puts a text into a command, and checks with one right only', () => {
  const text = readFileSync(join(import.meta.dir, '../.github/workflows/market.yml'), 'utf8');
  type Step = { run?: string; with?: object; env?: object };
  const flow = Bun.YAML.parse(text) as {
    permissions: object;
    jobs: Record<string, { permissions: object; steps: Step[] }>;
  };
  expect(flow.permissions).toEqual({});
  expect(flow.jobs.check!.permissions).toEqual({ issues: 'write' });
  for (const { steps } of Object.values(flow.jobs)) {
    expect(steps[0]!.with).toEqual({ ref: 'main', 'persist-credentials': false });
    for (const { run = '' } of steps) expect(run).not.toContain('${{');
    expect(steps.some((s) => s.run?.includes('--ignore-scripts'))).toBe(true);
    expect(Object.values(steps.at(-1)!.env!)).toEqual(['${{ github.token }}']);
  }
});
