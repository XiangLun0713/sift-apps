import { Code, List, Question, Sketch, Summary } from '../betas/Sketch';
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

const THREE = (
  <Sketch cols="2fr 3fr 4fr">
    <List />
    <span>
      <Summary />
      <Question />
    </span>
    <Code />
  </Sketch>
);
const ONE = (
  <Sketch cols="7fr 3fr">
    <span>
      <Summary />
      <Code />
    </span>
    <Question />
  </Sketch>
);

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
      more: {
        draws: [
          { name: 'Now', draw: THREE },
          { name: 'With it', draw: ONE },
          {
            name: 'With it, in focus mode',
            draw: (
              <Sketch cols="1fr 2fr 1fr" dark>
                <span />
                <Question />
              </Sketch>
            ),
          },
        ],
        points: [
          ['The question stays beside the lines it is about.'],
          ['The list is away until you ask for it.', 'list'],
          ['In focus mode only this PR can reach you.', 'focus'],
        ],
      },
    },
    {
      name: 'Put the code first',
      note: 'On the new page the code starts at the top. The summary and the question stand in one narrow column beside it.',
      also: 'new page one page summary beside wide code width layout',
      on: calm.beside,
      turn: calm.setBeside,
      more: {
        draws: [
          { name: 'The new page', draw: ONE },
          {
            name: 'With it',
            draw: (
              <Sketch cols="3fr 7fr">
                <span>
                  <Summary />
                  <Question />
                </span>
                <Code />
              </Sketch>
            ),
          },
        ],
        points: [
          ['It is a way to lay out the new page, so it turns that on too.'],
          ['The next PR has its name at the foot.', 'nextPr'],
          ['In a narrow window all of it is one column.'],
        ],
      },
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
        [
          'When Sift checks GitHub',
          'hours timetable schedule weekdays quiet night every off manual come back delay throttle',
        ],
        ['Out of sight', 'background covered closed'],
        ['Hear sooner from GitHub', 'notifications news signal at once asked mentioned checks failed'],
        ['Outlook rule', 'email inbox smart folder mailbox category'],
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
