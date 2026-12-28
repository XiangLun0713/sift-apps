import { feature } from '../feature';
import { SpaceSheet } from './SpaceSheet';
import { useMarketed } from './useMarketed';
import './spaces.css';

/** A way of working under one name. Who has only one never meets the word, but for the offer to save another. */
export const spaces = feature({
  id: 'spaces',
  use: useMarketed,
  Sheet: SpaceSheet,
  actions: ({ spaces: { all, at, many, hasRoom, pick, open } }) => [
    hasRoom && {
      name: 'Save as a workspace',
      group: 'panel',
      also: 'preset mode layout plugins sync density looks themes pet',
      run: () => open('save'),
    },
    ...(many ? all : []).map(({ id, name }) => ({
      id: `space ${id}`,
      name: `Workspace: ${name}`,
      group: 'panel' as const,
      also: 'switch mode',
      on: id === at,
      run: () => pick(id),
    })),
    many && {
      name: 'Change or share workspaces',
      group: 'panel',
      also: 'rename remove code add',
      run: () => open(null),
    },
  ],
});
