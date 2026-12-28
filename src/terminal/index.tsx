import { feature } from '../feature';
import { placeOf } from '../panels/layouts';
import { TERMINAL } from './place';
import './terminal.css';
import { TerminalPage } from './TerminalPage';
import { BOX, useTerminal } from './useTerminal';

/** A terminal in the folder of the pull request. This is only the place for it. The terminal itself is in `terminal/`. */
export const terminal = feature({
  id: 'terminal',
  use: useTerminal,
  sections: ({ layout }, { on }) => [
    on && {
      id: 'panel',
      title: 'Terminal',
      fill: true,
      // One box at a time, so in the brief it is only a line that opens it.
      ...(placeOf(layout.now, TERMINAL)
        ? { body: () => <div id={BOX} /> }
        : { go: () => layout.move(TERMINAL, 'Terminal', 'bottom') }),
    },
  ],
  pages: (_, own) => [
    {
      id: 'terminal',
      name: 'Terminal',
      group: 'Connections',
      at: 5,
      finds: [['Terminal', 'shell command line zsh']],
      brief: () => <TerminalPage {...own} />,
    },
  ],
});
