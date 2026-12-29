import type { Note } from './note';

export const NOTE_11: Note = {
  version: '1.1',
  name: 'Besan',
  why: [
    'Besan is one flour with a hundred lives. It becomes pakora, laddu or a pancake, and every kitchen has its own.',
    '1.1 is the one you make your own: the look, the layout, the plugins and the pets.',
  ],
  grain: ['#edc84f', '#f6dc7e', '#d6a92f', '#fbeaae'],
  ground: {
    win: '#33290a',
    ink: '#fff6e4',
    mid: '#dccfb8',
  },
  line: 'Make it yours',
  date: '29 December 2026',
  window: {
    start: 0,
    of: [
      {
        name: 'Looks',
        pic: 'v11-look-pasar-malam',
        to: 'yours',
      },
      {
        name: 'Questions',
        pic: 'v11-question-light',
        to: 'code',
      },
      {
        name: 'Terminal',
        pic: 'v11-term-dark',
        to: 'terminal',
      },
      {
        name: 'Layouts',
        pic: 'v11-layout2-light',
        to: 'layouts',
      },
      {
        name: 'Search',
        pic: 'v11-search-dark',
        to: 'more',
      },
    ],
  },
  parts: [
    {
      id: 'yours',
      title: 'A look of your own',
      skin: 'plum',
      text: 'Colours, corners, fonts and what stands behind it all. Share it as a code.',
      kind: 'strips',
      start: 2,
      of: [
        {
          name: 'Sift light',
          pic: 'v11-look-sift-light',
        },
        {
          name: 'Kopi',
          pic: 'v11-look-kopi',
        },
        {
          name: 'Pasar malam',
          pic: 'v11-look-pasar-malam',
        },
        {
          name: 'Pandan',
          pic: 'v11-look-pandan',
        },
        {
          name: 'Sift dark',
          pic: 'v11-look-sift-dark',
        },
      ],
    },
    {
      id: 'code',
      title: 'Notes became questions',
      kind: 'pair',
      slides: true,
      before: {
        pic: 'v10-code',
        alt: 'The code panel in 1.0, with short notes on the lines',
        name: '1.0',
      },
      after: {
        pic: 'v11-code',
        alt: 'The code panel in 1.1, with a question on its line and two buttons',
        name: '1.1',
      },
      points: [['It is fine', 'keep'], ['Ask the author', 'comment'], ['Approve counts what is left']],
      text: 'Each question stands on the line it is about.',
    },
    {
      id: 'terminal',
      title: 'A terminal beside the code',
      skin: 'night',
      kind: 'stage',
      by: 'switches',
      names: ['Terminal'],
      keys: ['terminal'],
      start: 1,
      views: [
        {
          pic: 'v11-term0',
          says: 'The pull request as you know it.',
        },
        {
          pic: 'v11-term',
          says: 'Run the tests in your own copy, without leaving the pull request.',
        },
      ],
      tag: 'Off until you turn it on in Settings, Terminal.',
    },
    {
      id: 'layouts',
      title: 'Six layouts, or your own',
      skin: 'soft',
      kind: 'stage',
      by: 'choice',
      names: ['Today', 'Fast lane', 'Deep read', 'Broken build', 'Conversation', 'Small corner'],
      start: 1,
      views: [
        {
          pic: 'v11-look-sift',
          says: 'List, brief and code.',
        },
        {
          pic: 'v11-layout2',
          says: 'The brief over the code.',
        },
        {
          pic: 'v11-layout3',
          says: 'The code first, the brief on the right.',
        },
        {
          pic: 'v11-layout4',
          says: 'The check log beside the code.',
        },
        {
          pic: 'v11-layout6',
          says: 'The comments over the brief.',
        },
        {
          pic: 'v11-layout7',
          says: 'One part at a time.',
        },
      ],
    },
    {
      id: 'half',
      title: 'Half the window',
      skin: 'pine',
      kind: 'half',
      whole: {
        pic: 'v11-look-sift',
        alt: 'Sift in a whole window',
      },
      brief: {
        pic: 'v11-narrow',
        alt: 'Sift in half a window, with the brief in front',
      },
      code: {
        pic: 'v11-narrowcode',
        alt: 'Sift in half a window, with the code in front',
      },
    },
    {
      id: 'more',
      title: 'Three more',
      kind: 'three',
      of: [
        {
          name: 'A marketplace',
          pic: 'v11-market',
          alt: 'A list with a layout, a look, a pet and a plugin to add',
        },
        {
          name: 'Workspaces',
          pic: 'v11-spaces',
          alt: 'Three ways of working, each under its name',
        },
        {
          name: 'Search every line',
          pic: 'v11-search',
          alt: 'The search with a line of code found in a pull request',
          from: 'middle',
        },
      ],
    },
    {
      id: 'sky',
      title: 'Up to four pets',
      skin: 'sky',
      text: 'They walk on your windows, and tell you what is worth stopping for.',
      kind: 'pets',
      floor: {
        pic: 'v11-look-sift',
        alt: 'The top of a window that the pets stand on',
      },
      of: [
        {
          pic: 'v12-pet-classic',
          alt: 'The cat',
        },
        {
          pic: 'v12-pet-classic1',
          alt: 'The rabbit',
        },
        {
          pic: 'v12-pet-classic2',
          alt: 'The robot',
        },
        {
          pic: 'v12-pet-classic3',
          alt: 'The chick',
        },
      ],
    },
  ],
  also: [
    'Read a whole stack as one diff',
    'Large pull requests open at once',
    'Open a pull request from Sift',
    'See which ones will clash',
    'Follow a merge until the checks are green',
    'Allow repositories one by one',
    'Your own sync times and quiet hours',
    'Keys you can change',
    'Write your own plugins',
  ],
};
