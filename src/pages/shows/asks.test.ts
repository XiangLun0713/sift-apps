import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASKS } from './asks';

test('the page names every kind of question that Rust can ask', () => {
  const rust = readFileSync(join(import.meta.dir, '../../../src-tauri/src/ai.rs'), 'utf8');
  const kinds = [.../pub enum Work \{([\s\S]*?)\n\}/.exec(rust)![1]!.matchAll(/^ {4}(\w+),$/gm)].map((m) => m[1]!);
  const listed = [.../const ALL: [^=]*= \[([\s\S]*?)\];/.exec(rust)![1]!.matchAll(/Work::(\w+)/g)].map((m) => m[1]!);
  expect(kinds.length).toBeGreaterThan(5);
  expect(listed).toEqual(kinds);
  expect(ASKS.map((a) => a.work)).toEqual(kinds);
});
