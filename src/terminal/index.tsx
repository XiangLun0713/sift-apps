import { feature } from '../feature';
import { beside } from '../pages/Beside';
import { Opens } from '../pages/shows/Opens';
import { placeOf } from '../panels/layouts';
import { TERMINAL } from './place';
import './terminal.css';
import { TerminalPage } from './TerminalPage';
import { BOX, useTerminal } from './useTerminal';

/** A terminal in the folder of the pull request. This is only the place for it. The terminal itself is in `terminal/`. */
export const terminal = feature({
  id: 'terminal',
  use: useTerminal,
  sections: ({ layout }, { on, go }) => [
    on && {
      id: 'panel',
      title: 'Terminal',
      fill: true,
      // One box at a time, so in the brief it is only a line that opens it.
      ...(placeOf(layout.now, TERMINAL) ? { body: () => <div id={BOX} />, enter: go } : { go }),
    },
  ],
  pages: (sift, own) => [
    {
      id: 'terminal',
      name: 'Terminal',
      group: 'Extras',
      about: 'A shell beside your PRs',
      at: 3,
      finds: [['Terminal', 'shell command line zsh']],
      ...beside(
        sift,
        () => <TerminalPage {...own} />,
        () => <Opens on={own.on} layout={sift.layout.mine} code={sift.chosen.code} />,
      ),
    },
  ],
});
