import { expect, test } from 'bun:test';
import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { type Feature, feature, sheetOf } from '../feature';
import { FEATURES } from '../features';
import { preset } from '../panels/layouts';
import { type Page, pageOf, rowOf } from '../shell/slots';
import { type Features, useFeatures } from './useFeatures';
import type { PanelState } from './usePanel';
import type { Sift } from './useSift';

const pressed: string[] = [];
const bell = feature<number>({
  id: 'bell',
  use: () => useState(3)[0],
  keys: (_, own) => ({ take: () => pressed.push(`bell ${own}`) }),
  actions: (_, own) => [{ name: `Ring ${own} times` }, own > 5 && { name: 'Stop' }],
  Sheet: ({ own }) => createElement('p', null, `Rang ${own} times`),
});
const rows = (...ids: string[]) => ids.map((id) => ({ id, title: id, brief: () => id }));
const full = feature({
  id: 'full',
  groups: () => [{ id: 'plans', name: 'Plans', rows: rows('one') }, { id: 'none', name: 'None', rows: [] }, false],
  sections: () => [{ id: 'log', title: 'Log', body: () => 'log' }, undefined],
  pages: () => [{ id: 'keys', name: 'Keyboard', group: 'Work', brief: () => 'keys' }],
});
const plain = feature({ id: 'plain', actions: () => [{ name: 'Plain' }] });

let live: Features;
let off: string[] = [];
/** Draws the features as the window does, with this sheet open. */
function Window({ all, panel }: { all: Feature[]; panel: PanelState['panel'] }) {
  const shell = { parts: { isOff: (id: string) => off.includes(id) } };
  const layout = { mine: preset('today') };
  live = useFeatures({ sheet: { panel, setPanel: () => {} }, layout, shell } as unknown as Sift, all);
  return live.sheets;
}
const draw = (all: Feature[], panel: PanelState['panel'] = null) =>
  renderToStaticMarkup(createElement(Window, { all, panel }));

test('a feature brings its own state, keys and actions', () => {
  draw([bell, plain]);
  live.keys().take?.({} as KeyboardEvent);
  expect(pressed).toEqual(['bell 3']);
  expect(live.actions().map((c) => c.name)).toEqual(['Ring 3 times', 'Plain']);
});

test('its sheet shows only while it is the open one', () => {
  expect(draw([bell])).toBe('');
  expect(draw([bell], 'help')).toBe('');
  expect(draw([bell], sheetOf('bell'))).toBe('<p>Rang 3 times</p>');
});

test('what it puts in the columns carries its name, and what is empty or does not apply is left out', () => {
  draw([full, feature({ ...full, id: 'other' })]);
  expect(live.groups.map((g) => g.id)).toEqual(['full/plans', 'other/plans']);
  expect(live.sections.map((s) => s.id)).toEqual(['full/log', 'other/log']);
  expect(live.pages.map((p) => p.id)).toEqual([pageOf('full', 'keys'), pageOf('other', 'keys')]);
  expect(live.at(rowOf('other', 'one'))?.brief()).toBe('one');
  expect(live.at(pageOf('full', 'keys'))?.brief()).toBe('keys');
  expect(live.at('acme/web#11')).toBeUndefined();
});

test('its sections and pages are in ⌘K', () => {
  draw([full]);
  expect(live.actions().map((c) => c.name)).toEqual(['Go to Log', 'Settings: Keyboard']);
});

test('a section you turned off is nowhere, unless you are writing in it', () => {
  const both = feature({
    id: 'both',
    sections: () => [
      { id: 'read', title: 'Read' },
      { id: 'write', title: 'Write', keep: true },
    ],
  });
  off = ['both/read', 'both/write'];
  draw([both]);
  off = [];
  expect(live.sections.map((s) => s.id)).toEqual(['both/write']);
  expect(live.actions().map((c) => c.name)).toEqual(['Go to Write']);
});

test('no two features have the same name', () => {
  expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length);
});

test('pages stand by group and place, whatever the order of the features', () => {
  const page = (id: string, group: Page['group'], at?: number) =>
    feature({ id, pages: () => [{ id, name: id, group, at, brief: () => id }] });
  draw([
    page('late', 'Work'),
    page('b', 'Work', 2),
    page('c', 'Connections', 1),
    page('a', 'Work', 1),
    page('e', 'Experience'),
  ]);
  expect(live.pages.map((p) => p.name)).toEqual(['e', 'a', 'b', 'late', 'c']);
});
