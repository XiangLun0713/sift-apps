import { expect, test } from 'bun:test';
import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { type Feature, feature, sheetOf } from '../feature';
import { FEATURES } from '../features';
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
const plain = feature({ id: 'plain', actions: () => [{ name: 'Plain' }] });

let live: Features;
/** Draws the features as the window does, with this sheet open. */
function Window({ all, panel }: { all: Feature[]; panel: PanelState['panel'] }) {
  live = useFeatures({ sheet: { panel, setPanel: () => {} } } as unknown as Sift, all);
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

test('no two features have the same name', () => {
  expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length);
});
