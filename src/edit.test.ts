import { expect, test } from 'bun:test';
import { changes, isEmpty } from './edit';

const lee = { name: 'lee', team: false, note: '' };
const web = { name: 'web', team: true, note: '' };
const ui = { name: 'ui', color: 'fff' };
const now = { title: 'Old', body: 'a\r\nb', labels: [ui], asked: [lee], reviewed: [] };

test('nothing changed is nothing to save', () => {
  expect(isEmpty(changes(now, { ...now, body: 'a\nb' }))).toBe(true);
});
test('only what differs, with the text it replaces', () => {
  const e = changes(now, { title: 'New', body: now.body, labels: [{ name: 'fix', color: '000' }], asked: [web] });
  expect(e).toEqual({
    title: ['Old', 'New'],
    body: null,
    add_labels: ['fix'],
    drop_labels: ['ui'],
    add_people: [],
    add_teams: ['web'],
    drop_people: ['lee'],
    drop_teams: [],
  });
  expect(isEmpty(e)).toBe(false);
});
test('a person and a team with one name are two', () => {
  expect(changes(now, { ...now, asked: [lee, { ...web, name: 'lee' }] }).add_teams).toEqual(['lee']);
});
