import { type Adds, api } from '../../src/api';
import type { Sift } from '../../src/app/useSift';
import { Added } from '../../src/plugins/Added';
import { By } from '../../src/plugins/By';
import { turnOn } from '../../src/plugins/live';
import { LONG, LONG_WORD, pr } from '../made-up';
import type { Part } from '../story';

const nothing = () => {};
/** The two parts of Sift that a place in the PR leads through. */
const sift = { trail: { leave: nothing }, goTo: nothing } as unknown as Sift;
const PR = pr(482, 'Stop old refunds', 'medium');
const says = (brief: Adds['brief']): Promise<Adds> =>
  Promise.resolve({ fills: ['brief'], panel: [], brief, comments: [], log: [], list: [], code: [], problems: [] });

/** Each story is a plugin of its own, because the same one is not asked twice. */
const added = (name: string, answer: () => Promise<Adds>) => () => {
  api.runPlugin = answer;
  turnOn([{ id: name, name, code: name, fills: ['brief'] }]);
  return <Added sift={sift} pr={PR} place="brief" />;
};

export const PLUGINS: Part[] = [
  {
    id: 'by',
    name: 'Sign of a plugin',
    group: 'Plugins',
    use: 'In front of all that a plugin adds, so that nobody takes it for a word of Sift. With the name, or with the name in the tooltip where there is no room.',
    not: 'For anything that Sift itself says.',
    stories: [
      { id: 'name', name: 'With the name', show: () => <By name="Largest file" /> },
      { id: 'alone', name: 'Alone', show: () => <By /> },
      { id: 'long', name: 'Very long text', show: () => <By name={LONG} /> },
    ],
  },
  {
    id: 'added',
    name: 'What plugins add',
    group: 'Plugins',
    use: 'At the end of a panel that plugins can fill. It keeps its room while a plugin runs, so nothing below it moves.',
    not: 'In the middle of what Sift says, or for something to press other than a place in the PR.',
    stories: [
      {
        id: 'said',
        name: 'With a place',
        show: added('Largest file', () =>
          says([{ text: 'Most of it is in one file', at: { path: 'src/refund.ts', line: 1 } }]),
        ),
      },
      { id: 'running', name: 'Running', show: added('Slow one', () => new Promise(nothing)) },
      { id: 'empty', name: 'Nothing to say', show: added('Quiet one', () => says([])) },
      {
        id: 'error',
        name: 'Error',
        show: added('Broken one', () =>
          Promise.reject(
            Object.assign(new Error('Stopped, because it took too long. A plugin gets half a second.'), { name: '' }),
          ),
        ),
      },
      {
        id: 'long',
        name: 'Very long text',
        show: added(LONG, () =>
          says([
            { text: LONG, at: { path: LONG_WORD, line: 1 } },
            { list: [LONG_WORD], more: 3 },
          ]),
        ),
      },
    ],
  },
];
