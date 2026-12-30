import { expect, test } from 'bun:test';
import { listOf, toLists, withList, withoutPlugin } from './lists';

const web = { on: ['One'], order: ['plugins/One'] };

test('a repository is the same one in other letters, and is never there twice', () => {
  const lists = withList({ 'Acme/Web': web }, 'acme/web', { ...web, on: ['Two'] });
  expect(lists).toEqual({ 'Acme/Web': { ...web, on: ['Two'] } });
  expect(listOf(lists, 'ACME/web')?.on).toEqual(['Two']);
  expect(withList(lists, 'acme/WEB', null)).toEqual({});
  expect(listOf(lists, null)).toBeUndefined();
});

test('a list that cannot be read turns nothing on', () => {
  expect(toLists({ 'acme/web': 'all', 'acme/api': { on: ['One', 3], order: null } })).toEqual({
    'acme/web': { on: [], order: [] },
    'acme/api': { on: ['One'], order: [] },
  });
  expect(toLists([web])).toEqual({});
  expect(withoutPlugin({ 'acme/web': web }, (id) => id !== 'One')).toEqual({ 'acme/web': { ...web, on: [] } });
});
