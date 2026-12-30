import { createElement } from 'react';
import { feature } from '../feature';
import { Drawn } from './Drawn';
import { stateOf } from './live';
import { PluginCode } from './PluginCode';
import { PluginList } from './PluginsPage';
import { usePlugins } from './usePlugins';
import { worksOn } from './where';

/** Small functions of your own that read a PR and say what to add. Sift runs them apart, and draws. */
export const plugins = feature({
  id: 'plugins',
  use: usePlugins,
  sections: (sift, own) => {
    const { pr } = sift.rows;
    return pr
      ? own.shown
          .filter((p) => p.fills.includes('panel') && worksOn(p, pr))
          .map((p) => ({
            id: p.id,
            title: p.name,
            count: 'Plugin',
            state: stateOf(p.code, pr),
            body: () => createElement(Drawn, { key: pr.key, sift, code: p.code, pr }),
          }))
      : [];
  },
  pages: (sift, own) => [
    {
      id: 'plugins',
      name: 'Plugins',
      group: 'Extras',
      about: 'Parts of Sift to turn on, off or write yourself',
      at: 6,
      empty: !own.box.at,
      brief: () => createElement(PluginList, { plugins: own, sift }),
      code: () => createElement(PluginCode, { plugins: own }),
    },
  ],
});
