import type { Note } from './note';

export const NOTE_13: Note = {
  version: '1.3',
  name: 'Durum',
  why: [
    'Durum is Latin for hard. A mill cracks the wheat, and sieves keep the golden heart of it for pasta.',
    '1.3 does that to code. Lines that only moved turn grey, and what you need to read keeps its colour.',
  ],
  grain: ['#e2b04a', '#f0cc78', '#c98f2c', '#f7e0a3'],
  date: 'December 2026',
  ground: {
    win: '#33240a',
    ink: '#fff6e4',
    mid: '#dccfb8',
  },
  line: 'See less, read faster',
  window: {
    start: 1,
    of: [
      {
        name: 'Weather',
        pic: 'v13-winpet-light',
        to: 'sky',
      },
      {
        name: 'Themes',
        pic: 'v13-t-golden',
        to: 'yours',
      },
      {
        name: 'Focus',
        pic: 'v13-focus-dark',
        to: 'see',
      },
      {
        name: 'One page',
        pic: 'v13-page-light',
        to: 'see',
      },
      {
        name: 'Code panel',
        pic: 'v13-new-dark',
        to: 'code',
      },
      {
        name: 'Hold ?',
        pic: 'v13-winhold-light',
        to: 'hold',
      },
    ],
  },
  parts: [
    {
      id: 'see',
      title: 'See less',
      skin: 'night',
      kind: 'stage',
      by: 'switches',
      names: ['Clean', 'Focus'],
      keys: ['everything', 'focus'],
      start: 1,
      views: [
        {
          pic: 'v13-new',
          says: 'Everything in sight: your list, the brief and the code.',
        },
        {
          pic: 'v13-page',
          says: 'Clean: one pull request is one page, with one question beside the code.',
        },
        {
          pic: 'v13-focus',
          says: 'Focus: one place at a time, and nothing else can reach you.',
        },
      ],
      tag: 'A beta. Turn on Try the new page in Settings, Beta features.',
    },
    {
      id: 'code',
      title: 'Colour only where you need to read',
      kind: 'pair',
      slides: true,
      before: {
        pic: 'v13-codeold',
        alt: 'The same code in 1.2, all lines in colour',
        name: '1.2',
      },
      after: {
        pic: 'v13-codenew',
        alt: 'The code panel in 1.3, with moved lines in grey',
        name: '1.3',
      },
      points: [['Moved lines go grey'], ['The map jumps'], ['Notes say what the change touches']],
      text: 'New code stays in colour.',
    },
    {
      id: 'hold',
      title: 'Try it before you mean it',
      skin: 'blue',
      kind: 'stage',
      by: 'choice',
      names: ['Hold ?', 'Press A', 'Made-up PRs'],
      views: [
        {
          pic: 'v13-hold1',
          says: 'Hold ? and your own list is drawn again. Nothing on it is real.',
        },
        {
          pic: 'v13-hold2',
          says: 'Press any key to see what it does. Let go, and nothing has happened.',
        },
        {
          pic: 'v13-practice',
          says: 'Or review four made-up pull requests. A small shop shows what each approval does.',
        },
      ],
    },
    {
      id: 'more',
      title: 'Three more',
      kind: 'three',
      of: [
        {
          name: 'A README is a page',
          pic: 'v13-readmenew',
          alt: 'The README as a page, with its changes marked',
        },
        {
          name: 'Suggest on several lines',
          pic: 'v13-suggest',
          alt: 'A suggestion written over lines 5 to 8',
          from: 'end',
        },
        {
          name: 'Comment on a whole file',
          pic: 'v13-file',
          alt: 'A comment on the whole file src/send.ts',
        },
      ],
    },
    {
      id: 'yours',
      title: 'Make it yours',
      skin: 'warm',
      text: 'Themes that move, from the marketplace. One changes the letters, the signs, the light and how a row leaves.',
      kind: 'strips',
      start: 7,
      of: [
        {
          name: 'White sand',
          pic: 'v13-t-whitesand',
        },
        {
          name: 'Blackout',
          pic: 'v13-t-blackout',
        },
        {
          name: 'Golden age',
          pic: 'v13-t-golden',
        },
        {
          name: 'Dusk root',
          pic: 'v13-t-deadroot',
        },
        {
          name: 'Cyber',
          pic: 'v13-t-cyber',
        },
        {
          name: 'Clockwork',
          pic: 'v13-t-clockwork',
        },
        {
          name: 'Mended',
          pic: 'v13-t-mended',
        },
        {
          name: 'Below',
          pic: 'v13-t-below',
        },
        {
          name: 'Dune',
          pic: 'v13-t-dune',
        },
        {
          name: 'Cold moon',
          pic: 'v13-t-coldmoon',
        },
        {
          name: 'Frenzy',
          pic: 'v13-t-frenzy',
        },
        {
          name: 'The fall',
          pic: 'v13-t-fall',
        },
        {
          name: 'Field',
          pic: 'v13-t-fieldhunt',
        },
        {
          name: 'Still blade',
          pic: 'v13-t-stillblade',
        },
        {
          name: 'One stone',
          pic: 'v13-t-stone',
        },
        {
          name: 'Yellow flame',
          pic: 'v13-t-yellowflame',
        },
        {
          name: 'Brutal',
          pic: 'v13-t-brutal',
        },
        {
          name: 'Tangle',
          pic: 'v13-t-tangle',
        },
        {
          name: 'Black ink',
          pic: 'v13-t-blackink',
        },
      ],
    },
    {
      id: 'sky',
      title: 'The pet has weather',
      skin: 'sky',
      kind: 'weather',
      of: [
        {
          pic: 'v13-pet-clear-10',
          alt: 'The pet in the sun',
        },
        {
          pic: 'v13-pet-rain-13',
          alt: 'The pet in the rain',
        },
        {
          pic: 'v13-pet-snow-10',
          alt: 'The pet in the snow',
        },
        {
          pic: 'v13-pet-clear-21',
          alt: 'The pet asleep at night',
        },
      ],
      tag: 'The sun and the moon follow your time zone. The weather is made up.',
    },
    {
      id: 'fast',
      title: 'Less waiting',
      kind: 'waiting',
    },
  ],
  also: [
    'A double-click approves one pull request, not two',
    'Sift asks once more before you approve a riskier one',
    'Take a minute to undo, if five seconds are too short',
    'Turn single letter keys off',
    'Added lines carry a plus, removed ones a minus',
    'One switch turns all animation off',
    'Collapse every file at once',
    'Press or drag the map to jump',
    'Double-click a name to follow it',
    'The key that takes you on lights up when you stop',
    'Claude’s questions and comments are one list: Y tells the author, X lets it go',
    'One sheet shows all you send, and asks for the verdict last',
    'Approve says how many lines you have not seen',
    'A new route without the check of its neighbour is a question',
    'All betas have one page in Settings',
    'J goes back and K goes on, with the keys of Vim or Gmail',
  ],
};
