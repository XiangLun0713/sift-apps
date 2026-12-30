import { feature } from '../feature';
import { keyLabel } from '../keys';
import { Appearance } from './Appearance';
import { beside } from './Beside';
import { Claude } from './Claude';
import { Comments } from './Comments';
import { PANELS } from './Panels';
import { Risk } from './Risk';
import { Asked } from './shows/Asked';
import { Day } from './shows/Day';
import { Posted } from './shows/Posted';
import { Rated } from './shows/Rated';
import { SmallSift } from './shows/SmallSift';
import { Sync } from './Sync';

/** The settings that belong to no other feature. A feature with settings of its own brings its own page. */
export const pages = feature({
  id: 'settings',
  betas: ({ calm }) => [
    {
      name: 'Try the new page',
      note: `On the calm screen a PR is one page with its questions beside the lines, and ${keyLabel('focus')} turns the window dark and lights one place at a time.`,
      also: 'one page clean focus mode dark night calm lamp',
      on: calm.beta,
      turn: calm.setBeta,
    },
    {
      name: 'Put the code first',
      note: 'On the new page the code starts at the top. The summary and the question stand in one narrow column beside it.',
      also: 'new page one page summary beside wide code width layout',
      on: calm.beside,
      turn: calm.setBeside,
    },
  ],
  pages: (sift) => [
    {
      id: 'appearance',
      name: 'Appearance',
      group: 'For your reviews',
      at: 7,
      finds: [
        ['Theme', 'dark light colour system mac automatic'],
        ['Animation', 'motion reduce motion movement moving still accessibility'],
        ['Light look', 'theme colours own day moving animated scene'],
        ['Dark look', 'theme colours own night moving animated scene'],
        ['Density', 'compact comfortable space closer lines'],
        ['Text size', 'font larger smaller'],
        ['Code size', 'font larger smaller'],
        ['Keep descriptions open'],
        [PANELS, 'part section turn off nudge pictures comments who else uses it your own service'],
      ],
      ...beside(
        sift,
        () => <Appearance sift={sift} />,
        () => <SmallSift look={sift.look} />,
      ),
    },
    {
      id: 'sync',
      name: 'Sync and alerts',
      group: 'For your reviews',
      at: 3,
      finds: [
        ['Start at login', 'open launch'],
        ['Sync with GitHub', 'refresh minutes'],
        ['When Sift checks GitHub', 'hours timetable schedule weekdays quiet night every off manual come back'],
        ['Out of sight', 'background covered closed'],
        ['Hear sooner from GitHub', 'notifications news signal at once asked mentioned checks failed'],
        ['Outlook rule', 'email inbox folder mailbox'],
        ['Alerts for your own PRs', 'notifications test'],
      ],
      ...beside(
        sift,
        () => <Sync sift={sift} />,
        () => <Day times={sift.chosen.sync} now={sift.queue.now} />,
      ),
    },
    {
      id: 'risk',
      name: 'Risk',
      group: 'For your reviews',
      at: 4,
      finds: [['What makes a change high risk', 'rules paths']],
      ...beside(
        sift,
        () => <Risk sift={sift} />,
        () => <Rated sift={sift} />,
      ),
    },
    {
      id: 'comments',
      name: 'Comments',
      group: 'For your reviews',
      at: 5,
      finds: [
        ['Put in front of a comment', 'tag suggestion question'],
        ['Your writing style', 'tone voice'],
        ['Learn from your past comments', 'copy tone'],
      ],
      ...beside(
        sift,
        () => <Comments sift={sift} />,
        () => <Posted tags={sift.chosen.tags} />,
      ),
    },
    {
      id: 'claude',
      name: 'Claude',
      group: 'For your reviews',
      at: 2,
      finds: [
        ['When Claude reads a pull request', 'off every ai'],
        ['About you'],
        ['Language', 'english'],
        ['Folder with your checkouts', 'code path'],
        ['Your own service', 'ai bot account reviews'],
      ],
      ...beside(
        sift,
        () => <Claude sift={sift} />,
        () => <Asked config={sift.chosen} />,
      ),
    },
  ],
});
