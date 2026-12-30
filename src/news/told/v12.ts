import type { Note } from './note';

export const NOTE_12: Note = {
  version: '1.2',
  name: 'Cocoa',
  why: [
    'Tip all the cocoa in at once and you get lumps. So you sift it in, a little at a time.',
    '1.2 is that spoonful: one question, beside its code, and the rest when you ask for it.',
  ],
  grain: ['#6b3f2a', '#8a5638', '#4c2a1b', '#a8714c'],
  ground: {
    win: '#f0dccb',
    ink: '#2b1710',
    mid: '#6b4a38',
  },
  line: 'One thing at a time',
  date: '30 December 2026',
  window: {
    start: 0,
    of: [
      {
        name: 'One question',
        pic: 'v12-calm-light',
        to: 'see',
      },
      {
        name: 'Everything',
        pic: 'v12-all-dark',
        to: 'see',
      },
      {
        name: 'Help',
        pic: 'v12-help0-light',
        to: 'help',
      },
      {
        name: 'Make a stack',
        pic: 'v12-cut1-dark',
        to: 'stack',
      },
      {
        name: 'Quiet sync',
        pic: 'v12-sync1-light',
        to: 'sync',
      },
    ],
  },
  parts: [
    {
      id: 'see',
      title: 'Only what you need now',
      skin: 'night',
      kind: 'stage',
      by: 'switches',
      names: ['Show everything'],
      keys: ['everything'],
      views: [
        {
          pic: 'v12-calm',
          says: 'One question at a time, beside its code.',
        },
        {
          pic: 'v12-all',
          says: 'The rest is one press away.',
        },
      ],
    },
    {
      id: 'code',
      title: 'Critical code first',
      kind: 'pair',
      before: {
        pic: 'v12-critall',
        alt: 'All code of the change: a long table of regions comes first',
        name: 'All code',
      },
      after: {
        pic: 'v12-crit',
        alt: 'Only the critical code, with the long table closed',
        name: 'Critical',
      },
      points: [['The long table stays closed'], ['Each place says why'], ['One key opens more', 'whole']],
      text: 'Fixed rules pick where to start. They never say that the rest is safe.',
      tag: 'A trial. Turn it on in Settings, Beta features.',
    },
    {
      id: 'stack',
      title: 'One branch, several pull requests',
      skin: 'pine',
      kind: 'stage',
      by: 'choice',
      names: ['Your branch', 'Cut it'],
      views: [
        {
          pic: 'v12-cut0',
          says: 'Three commits, the oldest first.',
        },
        {
          pic: 'v12-cut1c',
          says: 'Cut where the next pull request starts. Sift makes the stack.',
        },
      ],
    },
    {
      id: 'help',
      title: 'Say what you want to do',
      skin: 'blue',
      kind: 'stage',
      by: 'choice',
      names: ['Ask', 'Take me there'],
      views: [
        {
          pic: 'v12-help0c',
          says: 'Press ? and type a word, such as later.',
        },
        {
          pic: 'v12-help1c',
          says: 'Help opens the place for you.',
        },
      ],
    },
    {
      id: 'sync',
      title: 'Sync when you like',
      skin: 'soft',
      kind: 'stage',
      by: 'choice',
      names: ['On a schedule', 'When I come back', 'Off'],
      views: [
        {
          pic: 'v12-sync0',
          says: 'Every few minutes, with quiet hours if you want them.',
        },
        {
          pic: 'v12-sync1c',
          says: 'Only when you come back to Sift.',
        },
        {
          pic: 'v12-sync2',
          says: 'Only when you ask.',
        },
      ],
    },
    {
      id: 'sky',
      title: 'One cat, five styles',
      skin: 'sky',
      text: 'Give it a job too. It holds up how many reviews or clashes wait.',
      kind: 'pets',
      of: [
        {
          pic: 'v12-pet-classic',
          alt: 'The cat, drawn as Classic',
          name: 'Classic',
        },
        {
          pic: 'v12-pet-new',
          alt: 'The cat, drawn as Flat',
          name: 'Flat',
        },
        {
          pic: 'v12-pet-ink',
          alt: 'The cat, drawn as Ink',
          name: 'Ink',
        },
        {
          pic: 'v12-pet-pixels',
          alt: 'The cat, drawn as Pixels',
          name: 'Pixels',
        },
        {
          pic: 'v12-pet-clay',
          alt: 'The cat, drawn as Clay',
          name: 'Clay',
        },
      ],
    },
  ],
  also: [
    'Each change has its own five seconds to undo',
    'New versions load by themselves',
    'Go back to the version before',
    'Remove plugins you added',
    'See which packages a pull request changes',
    'Settings show what they do',
    'Check that everything Sift needs works',
  ],
};
