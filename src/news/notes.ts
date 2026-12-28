/** The release notes: a few pictures and few words. The list of every change is in the folders beside this file. */
export type Card = {
  /** Names its pictures, `docs/notes/<id>-light.png` and `-dark.png`. */
  id: string;
  title: string;
  what: string;
  /** What the picture shows, for who can't see it. */
  alt: string;
};
export type Note = { version: string; line: string; cards: Card[]; also: string[] };

/** The newest first. */
export const NOTES: Note[] = [
  {
    version: '1.1',
    line: 'Make it yours.',
    cards: [
      {
        id: 'looks',
        title: 'A look of your own',
        what: 'Pick one, or change the colours, corners, fonts and backdrop. Share it as a code.',
        alt: 'The same pull request in four looks: light, warm brown, dark green, and purple with lanterns',
      },
      {
        id: 'terminal',
        title: 'A terminal beside the code',
        what: 'Run commands in your own copy of the repository. Off until you turn it on.',
        alt: 'A terminal under the diff, in the folder of the repository',
      },
      {
        id: 'market',
        title: 'A marketplace',
        what: 'Plugins, layouts, looks, pets and workspaces that others made. Each starts off.',
        alt: 'A list with a layout, a look, a pet and a plugin, each with a button to add it',
      },
      {
        id: 'spaces',
        title: 'Workspaces',
        what: 'Keep a way of working under a name, and switch all of it at once.',
        alt: 'Three workspaces in a list: Usual, Deep work and Quick round',
      },
      {
        id: 'pets',
        title: 'Up to four pets',
        what: 'They walk on your windows and come to the one you use.',
        alt: 'Four pets on the desktop, on the edges of two windows',
      },
      {
        id: 'narrow',
        title: 'Half the window',
        what: 'Make Sift narrow and its parts go under tabs. Compact fits in more.',
        alt: 'Sift in a narrow window, with the tabs Brief and Code',
      },
    ],
    also: [
      'Large pull requests open at once',
      'Moved code and comments no longer count as size',
      'Allow repositories one by one',
      'Your own sync times and quiet hours',
      'A layout for each repository',
      'Light or dark with your Mac',
    ],
  },
  {
    version: '1.0',
    line: 'Your pull request queue, down to what matters.',
    cards: [
      {
        id: 'questions',
        title: 'Know where to look',
        what: 'What needs your judgement is a question on its line. Press Y or C.',
        alt: 'A question on a changed line, with the buttons It is fine and Ask kim',
      },
      {
        id: 'draft',
        title: 'Claude drafts, you decide',
        what: 'Keep, edit or drop each comment. Nothing is posted before you do.',
        alt: 'A comment drafted by Claude on a line, waiting to be kept, dropped or edited',
      },
      {
        id: 'yours',
        title: 'Your own, by next step',
        what: 'See whose move it is on each of your pull requests, and what blocks it.',
        alt: 'A pull request of your own with its next step, Reply to lee, and one open thread',
      },
      {
        id: 'search',
        title: 'Find any line',
        what: 'Search every diff in your lists, or narrow them with words such as risk:high.',
        alt: 'The search with a line of code found in a pull request',
      },
      {
        id: 'layouts',
        title: 'Six layouts',
        what: 'Press L to pick one, or drag any part where you want it.',
        alt: 'The six layouts as small pictures',
      },
      {
        id: 'pet',
        title: 'A pet, if you like',
        what: 'It tells you what is worth stopping for. Design your own.',
        alt: 'Kopi, an orange cat, with the buttons Walk, Sit, Wave, Sleep and Pick up',
      },
    ],
    also: [
      'Read a stack as one diff',
      'Open a pull request from Sift',
      'See which ones will clash',
      'Follow a merge until the checks are green',
      'Keys you can change',
      'Works with Claude off',
    ],
  },
];
