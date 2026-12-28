import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import type { Command } from '../Palette';
import type { ToolId } from './tools';

/** Shows a part of the brief that is not pinned, opens it and puts the cursor on it. */
function open({ shell, layout }: Sift, tool: ToolId, button: string) {
  shell.ask(tool);
  layout.turn('brief');
  onceDrawn(() => {
    const at = document.querySelector<HTMLElement>(`#brief ${button}`);
    // You can be in ⌘K again by now, and the cursor stays where you are.
    if (!at || document.querySelector('dialog[open]')) return;
    const shut = at.closest('details')?.open === false || at.getAttribute('aria-expanded') === 'false';
    if (shut) at.click();
    at.focus({ preventScroll: true });
    at.scrollIntoView({ block: 'nearest' });
  });
}

/** The parts of the brief that have no key of their own. */
export const partsOf = (sift: Sift): Command[] => [
  {
    name: 'Show all checks',
    tool: 'checks',
    group: 'go',
    also: 'ci passed',
    run: () => open(sift, 'checks', '[data-fact=CI] button'),
  },
  {
    name: 'Show the files',
    tool: 'files',
    group: 'go',
    also: 'contents folder',
    run: () => open(sift, 'files', '[data-part=files] summary'),
  },
  {
    name: 'Show the comments by bots',
    tool: 'bots',
    group: 'go',
    also: 'hidden',
    run: () => open(sift, 'bots', '[data-part=bots] summary'),
  },
];
