import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import type { Command } from '../Palette';

/** Opens the facts, and in them this part, with the cursor on it. */
function open({ shell, layout }: Sift, button: string) {
  shell.setFacts(true);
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
    run: () => open(sift, '[data-fact=CI] button'),
  },
  {
    name: 'Show the files',
    tool: 'files',
    group: 'go',
    also: 'contents folder',
    run: () => open(sift, '[data-part=files] summary'),
  },
  {
    name: 'Show the comments by bots',
    tool: 'bots',
    group: 'go',
    also: 'hidden',
    run: () => open(sift, '[data-part=bots] summary'),
  },
];
