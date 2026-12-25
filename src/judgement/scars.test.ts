import { expect, test } from 'bun:test';
import type { Later, ScarsPage } from '../api';
import { summary } from './Scars';

const pr = { owner: 'acme', repo: 'web', number: 1 };
const back = (...how: Later['how'][]): ScarsPage['back'][number] => ({
  pr,
  title: 'One',
  merged: 0,
  by: how.map((h) => ({ pr, title: 'Two', how: h, days: 1 })),
});

test('the summary counts a PR once, and undone weighs more than fixed', () => {
  const page = { back: [back('fixed', 'undid'), back('fixed'), back('fixed')], looked: 9, waiting: 1 };
  expect(summary(page)).toBe(
    'Of 9 merged PRs you approved, 1 was undone and 2 needed a fix. 1 still waits for the thirty days.',
  );
});

test('no result is never called a good result', () => {
  expect(summary({ back: [], looked: 0, waiting: 3 })).toBe(
    'Nothing to look back at yet. 3 still wait for the thirty days.',
  );
  expect(summary({ back: [], looked: 0, waiting: 0 })).toBe('You have not approved a PR in Sift yet.');
  expect(summary({ back: [], looked: 1, waiting: 0 })).toBe('Of 1 merged PR you approved, none came back.');
});
