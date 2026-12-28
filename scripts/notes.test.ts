import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NOTES } from '../src/news/notes';
import { markdown } from './notes';

const docs = join(import.meta.dir, '../docs');

test('each note has its pictures in light and dark, and the text for GitHub says the same', () => {
  for (const note of NOTES) {
    for (const { id } of note.cards)
      for (const theme of ['light', 'dark']) expect(existsSync(join(docs, `notes/${id}-${theme}.png`)), id).toBe(true);
    // After a change to a note: bun scripts/notes.ts
    expect(readFileSync(join(docs, `releases/${note.version}.md`), 'utf8')).toBe(markdown(note));
  }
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
