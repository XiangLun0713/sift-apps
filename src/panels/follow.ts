import { onceDrawn } from '../app/useScroll';

/** The id of a panel's name, in a place of its own. */
export const panelId = (id: string) => `panel ${id}`;
/** The same in the brief. */
export const sectionId = (id: string) => `section ${id}`;
/** What was pressed can go away with a move, so the cursor follows the panel to its name. */
export const follow = (id: string) =>
  onceDrawn(() => (document.getElementById(panelId(id)) ?? document.getElementById(sectionId(id)))?.focus());
