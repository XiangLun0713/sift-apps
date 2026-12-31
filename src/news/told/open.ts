import { useSyncExternalStore } from 'react';
import { isStill } from '../../still';
import { type Note, NOTES } from './note';

/** The note that is open and the part you are at. The list and the note stand in two columns, so it is kept here. */
let now: { note: Note; part: string } = { note: NOTES[0]!, part: '' };
const heard = new Set<() => void>();
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
function turn(next: typeof now) {
  now = next;
  for (const f of heard) f();
}
export const openNote = (note: Note) => turn({ note, part: '' });
/** A note on its way out has nothing more to say about where you are. */
export const reach = (note: Note, part: string) => note === now.note && part !== now.part && turn({ ...now, part });
export const useOpen = () => useSyncExternalStore(subscribe, () => now);

export const idOf = (part: string) => `told-${part}`;
export const goTo = (part: string) =>
  document.getElementById(idOf(part))?.scrollIntoView({ behavior: isStill() ? 'auto' : 'smooth' });
