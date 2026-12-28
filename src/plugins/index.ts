import { createElement } from 'react';
import { feature } from '../feature';
import { Drawn } from './Drawn';
import { PluginCode, PluginList } from './PluginsPage';
import { usePlugins } from './usePlugins';

/** Small functions of your own that read a PR and say what to show. Sift runs them apart, and draws. */
export const plugins = feature({
  id: 'plugins',
  use: usePlugins,
  sections: ({ rows: { pr } }, own) =>
    pr
      ? own.shown.map((p) => ({
          id: p.name,
          title: p.name,
          count: 'Plugin',
          body: () => createElement(Drawn, { key: pr.key, runs: own.runs, code: p.code, pr }),
        }))
      : [],
  pages: (sift, own) => [
    {
      id: 'plugins',
      name: 'Plugins',
      group: 'Connections',
      at: 3,
      brief: () => createElement(PluginList, { plugins: own, sift }),
      code: () => createElement(PluginCode, { plugins: own }),
    },
  ],
});
