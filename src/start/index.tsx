import { feature } from '../feature';
import { OWN_AI } from './OwnAi';
import { StartPage } from './StartPage';
import { ID, PAGE, useStart } from './useStart';
import './start.css';

const ALSO = 'onboarding checklist first start welcome setup';
const ALSO_AI = 'prompt chat assistant code onboarding';

/** What is left of a first start, on a page that goes once nothing is. */
export const start = feature({
  id: ID,
  use: useStart,
  pages: (sift, own) => [
    own.listed && {
      id: 'start',
      name: 'Getting started',
      group: 'For your reviews',
      at: 0,
      finds: [
        ['Getting started', ALSO],
        [OWN_AI, ALSO_AI],
      ],
      brief: () => <StartPage sift={sift} start={own} />,
    },
  ],
  // A page that is not in the list has no line in ⌘K of its own.
  actions: ({ moves }, { listed }) =>
    listed
      ? []
      : [
          { name: 'Getting started', group: 'setting', also: ALSO, run: () => moves.openPage(PAGE) },
          { name: OWN_AI, group: 'setting', also: ALSO_AI, run: () => moves.openPage(PAGE, OWN_AI) },
        ],
});
