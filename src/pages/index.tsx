import { feature } from '../feature';
import { Appearance } from './Appearance';
import { Claude } from './Claude';
import { Comments } from './Comments';
import { Risk } from './Risk';
import { Sync } from './Sync';

/** The settings that belong to no other feature. A feature with settings of its own brings its own page. */
export const pages = feature({
  id: 'settings',
  pages: (sift) => [
    {
      id: 'appearance',
      name: 'Appearance',
      group: 'Experience',
      at: 1,
      finds: [
        ['Theme', 'dark light colour system mac automatic'],
        ['Light look', 'theme colours own day'],
        ['Dark look', 'theme colours own night'],
        ['Density', 'compact comfortable space closer lines'],
        ['Text size', 'font larger smaller'],
        ['Code size', 'font larger smaller'],
        ['Keep descriptions open'],
      ],
      brief: () => <Appearance sift={sift} />,
    },
    {
      id: 'sync',
      name: 'Sync and alerts',
      group: 'Work',
      at: 2,
      finds: [
        ['Start at login', 'open launch'],
        ['Sync with GitHub', 'refresh minutes'],
        ['When Sift checks GitHub', 'hours timetable schedule weekdays quiet night every'],
        ['Out of sight', 'background covered closed'],
        ['Hear sooner from GitHub', 'notifications news signal at once asked mentioned checks failed'],
        ['Outlook rule', 'email inbox folder mailbox'],
        ['Alerts for your own PRs', 'notifications test'],
      ],
      brief: () => <Sync sift={sift} />,
    },
    {
      id: 'risk',
      name: 'Risk',
      group: 'Work',
      at: 3,
      finds: [['What makes a change high risk', 'rules paths']],
      brief: () => <Risk sift={sift} />,
    },
    {
      id: 'comments',
      name: 'Comments',
      group: 'Work',
      at: 4,
      finds: [
        ['Put in front of a comment', 'tag suggestion question'],
        ['Your writing style', 'tone voice'],
        ['Learn from your past comments', 'copy tone'],
      ],
      brief: () => <Comments sift={sift} />,
    },
    {
      id: 'claude',
      name: 'Claude',
      group: 'Connections',
      at: 1,
      finds: [
        ['When Claude reads a pull request', 'off every ai'],
        ['About you'],
        ['Language', 'english'],
        ['Folder with your checkouts', 'code path'],
        ['Your own service', 'ai bot account reviews'],
      ],
      brief: () => <Claude sift={sift} />,
    },
  ],
});
