import type { Note } from './note';

export const NOTE_10: Note = {
  version: '1.0',
  name: 'Atta',
  why: [
    'Atta is the flour of every day. The grain goes in, the coarse bran stays in the sieve, and what falls through becomes bread.',
    '1.0 began the same way. The whole queue goes in, and what matters comes out.',
  ],
  grain: ['#cfa77a', '#e2c49d', '#b0865a', '#f0dcc0'],
  ground: {
    win: '#33220f',
    ink: '#fff6e4',
    mid: '#dccfb8',
  },
  line: 'Down to what matters',
  date: '24 December 2026',
  window: {
    start: 2,
    of: [
      {
        name: 'Your list',
        pic: 'v10-list-light',
        to: 'see',
      },
      {
        name: 'Risk',
        pic: 'v10-risk-dark',
        to: 'more',
      },
      {
        name: 'Where to look',
        pic: 'v10-read2-light',
        to: 'see',
      },
      {
        name: 'A draft',
        pic: 'v10-draft1-dark',
        to: 'code',
      },
      {
        name: 'Your own',
        pic: 'v10-own-light',
        to: 'more',
      },
    ],
  },
  parts: [
    {
      id: 'sieve',
      title: 'Most lines can wait',
      skin: 'soft',
      kind: 'sieve',
    },
    {
      id: 'see',
      title: 'One key, one place',
      skin: 'night',
      kind: 'stage',
      by: 'steps',
      views: [
        {
          pic: 'v10-read1',
          says: '“Is sending twice safe when the first reply is lost?”',
        },
        {
          pic: 'v10-read2',
          says: '“What happens to an order after the last try.”',
        },
        {
          pic: 'v10-read3',
          says: '“The state has a new name. Do old orders have it?”',
        },
      ],
    },
    {
      id: 'code',
      title: 'Claude drafts. You decide',
      kind: 'pair',
      before: {
        pic: 'v10-cdraft1',
        alt: 'A comment drafted by Claude on its line, with Keep, Drop and Edit',
        name: 'Drafted',
      },
      after: {
        pic: 'v10-cdraft2',
        alt: 'The first comment is kept, and the next one waits',
        name: 'One kept',
      },
      first: 'before',
      points: [
        ['Keep', 'keep'],
        ['Drop', 'drop'],
        ['Edit', 'edit'],
      ],
      text: 'Nothing is posted before you do it.',
    },
    {
      id: 'undo',
      title: 'Five seconds to change your mind',
      skin: 'blue',
      kind: 'undo',
    },
    {
      id: 'more',
      title: 'Three more',
      kind: 'three',
      of: [
        {
          name: 'Risk, with its reasons',
          pic: 'v10-brisk',
          alt: 'A low risk with the reason: 15 lines of shipped code, with tests',
        },
        {
          name: 'Your own, and what blocks them',
          pic: 'v10-bown',
          alt: 'A pull request of your own with an open thread from lee',
        },
        {
          name: 'Works with Claude off',
          pic: 'v10-boff',
          alt: 'The same pull request without a word from Claude',
        },
      ],
    },
  ],
  also: [
    'Say how much time you have',
    'Put one away until tomorrow',
    'See only what changed since your review',
    'Suggest a change',
    'A failed check opens at its first error',
    'Merge, update and edit your own',
    'Open a pull request from Chrome',
  ],
};
