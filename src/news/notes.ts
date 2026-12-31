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
    version: '1.4',
    line: 'Many things, now one.',
    cards: [
      {
        id: 'sand',
        title: 'A new look, White sand',
        what: 'Softer, by day and by night, with a new icon. The old look is still there.',
        alt: 'A pull request in the new look: the list, the brief and the code',
      },
      {
        id: 'whole',
        title: 'A stack is one change',
        what: 'Press a stack to read it whole. You still answer each pull request by itself.',
        alt: 'The code of three pull requests as one, with a line crossed out that a later one writes again',
      },
      {
        id: 'asks',
        title: 'Approve says what is open',
        what: 'It names the questions that are left. Press it again in time to take an approval back.',
        alt: 'A message that 2 questions are left, with a button to approve anyway',
      },
      {
        id: 'find',
        title: 'Settings in one frame',
        what: 'Type to find any setting, and see on one page whether your connections work.',
        alt: 'The settings with a word typed in their search and the one setting it finds',
      },
      {
        id: 'animate',
        title: 'One list of themes',
        what: 'The ones that move stand with all the others, each with a switch for its animation.',
        alt: 'The page Appearance in the golden theme Golden age, with the looks to choose from',
      },
      {
        id: 'fault',
        title: 'Find the fault',
        what: 'Old code of your own repositories, just before someone fixed it. Which line is wrong?',
        alt: 'Five lines of code with the wrong one in red and the fix below it in green',
      },
    ],
    also: [
      'Right-click almost anything for what you can do with it',
      'Stop a draft that takes too long',
      'Remove a PR from your queue for good',
      'Sift opens sooner, and in full screen if it was',
      'No plugin comes with Sift now. The ones you used stay',
      'Each pet has a style of its own, and weather on your desktop',
    ],
  },
  {
    version: '1.3',
    line: 'See less, read faster.',
    cards: [
      {
        id: 'moved',
        title: 'Colour where it counts',
        what: 'Lines that only moved turn grey. What you need to read keeps its colour.',
        alt: 'A function that moved to another file in grey, with its one new line in green',
      },
      {
        id: 'send',
        title: 'One look before it goes',
        what: 'One sheet shows all you send and what stays behind, and asks for the verdict last.',
        alt: 'The sheet Your review with one comment, two that stay behind and the three verdicts',
      },
      {
        id: 'hold',
        title: 'Hold ? to try a key',
        what: 'Your own list, drawn again. Press anything. Let go, and nothing has happened.',
        alt: 'A blue frame around a drawn list, which says that A approves a pull request',
      },
      {
        id: 'moving',
        title: 'Themes that move',
        what: 'Add one from the marketplace. One switch turns all animation off.',
        alt: 'The same pull request in four themes, from white sand to black',
      },
      {
        id: 'page',
        title: 'One page, as a beta',
        what: 'A pull request as one page, with one question at a time. Off until you turn it on.',
        alt: 'A pull request on one page: its title, its code, and one question beside it',
      },
      {
        id: 'weather',
        title: 'Weather for the pet',
        what: 'The sun and the moon follow your time zone. The weather is made up.',
        alt: 'An orange cat in its room with the sun and three clouds',
      },
    ],
    also: [
      'Comment on several lines, or on a whole file',
      'Read a README as a page',
      'Questions and drafted comments are one list',
      'Approve says how many lines you have not seen',
      'Try Sift on four made-up pull requests',
      'With the keys of Vim or Gmail, J goes back and K goes on',
    ],
  },
  {
    version: '1.2',
    line: 'One thing at a time.',
    cards: [
      {
        id: 'calm',
        title: 'Only what you need now',
        what: 'One question at a time, beside its code. The rest is one press away.',
        alt: 'A pull request with one line of facts and one question, beside the code it is about',
      },
      {
        id: 'critical',
        title: 'Critical code first',
        what: 'Fixed rules pick where to start. A trial, off until you turn it on.',
        alt: 'A diff with the choices Critical, All code and Everything, and 34 lines not opened',
      },
      {
        id: 'cutting',
        title: 'Make a stack',
        what: 'Cut one branch into several pull requests, or put open ones on each other.',
        alt: 'The sheet Make a stack with the branch and title of two layers',
      },
      {
        id: 'help',
        title: 'Help that takes you there',
        what: 'Press ? and say what you want to do.',
        alt: 'Help with the card Put a PR away for later, its four steps and the button Take me there',
      },
      {
        id: 'quiet',
        title: 'Sync when you like',
        what: 'On a schedule, when you come back, or only when you ask.',
        alt: 'The setting When Sift checks GitHub with On a schedule, When I come back and Off',
      },
      {
        id: 'styles',
        title: 'Pets with a style and a job',
        what: 'Five styles. Each pet can hold up how many reviews or clashes wait.',
        alt: 'The same cat in five styles: Classic, Flat, Ink, Pixels and Clay',
      },
    ],
    also: [
      'Each change has its own five seconds to undo',
      'Updates load by themselves, and you can go back',
      'Remove plugins you added',
      'See which packages a pull request changes',
      'Settings show what they do',
      'Check that everything Sift needs works',
    ],
  },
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
