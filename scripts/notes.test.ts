import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NOTES } from '../src/news/notes';
import { markdown } from './notes';

const docs = join(import.meta.dir, '../docs');

test('each note has its pictures in light and dark', () => {
  for (const { id } of NOTES.flatMap((n) => n.cards))
    for (const theme of ['light', 'dark']) expect(existsSync(join(docs, `notes/${id}-${theme}.png`)), id).toBe(true);
});

test('the release has the words of the notes, and pictures that stay as they are', () => {
  // After a change to a note: bun scripts/notes.ts 1.2.0
  const told = (version: string) => readFileSync(join(docs, `releases/${version}.0.md`), 'utf8');
  for (const { version, cards } of NOTES.filter((n) => n.version !== '1.0')) {
    expect(told(version)).toBe(markdown(`${version}.0`));
    for (const { title } of cards) expect(told(version)).toContain(`<b>${title}</b>`);
    expect(told(version)).not.toContain('/main/docs/');
  }
  const text = told('1.1');
  // 1.0.0 had these already.
  const since = text.slice(text.indexOf('Also new since 1.0.0'));
  expect(since).toContain('<b>Six layouts</b>');
  expect(since).not.toMatch(/Claude drafts|Claude off/);
  expect(() => markdown('9.9.0')).toThrow('no note for 9.9');
});

test('a release takes its own text, and is named like the one before it', async () => {
  const release = await Bun.file(join(docs, '../.github/workflows/release.yml')).text();
  expect(release).toContain('docs/releases/$VERSION.md');
  expect(release).toContain('--title "Sift $VERSION"');
});

test('a note stays short', () => {
  for (const { cards, also } of NOTES) {
    expect(cards.length).toBeLessThanOrEqual(6);
    for (const { title, what } of cards) {
      expect(title.length).toBeLessThanOrEqual(30);
      expect(what.length).toBeLessThanOrEqual(90);
    }
    expect(also.length).toBeLessThanOrEqual(6);
  }
});
