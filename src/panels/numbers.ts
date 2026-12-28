import { isTaken, type KeyId } from '../keys';
import { CORE, isCore, type Layout, type Place, PLACES } from './layouts';

const NUMBERS = ['panel1', 'panel2', 'panel3', 'panel4', 'panel5', 'panel6', 'panel7', 'panel8', 'panel9'] as const;

/** The key that folds a place. */
export const FOLDS: Partial<Record<Place, KeyId>> = { left: 'foldLeft', right: 'foldRight', bottom: 'foldBottom' };

/**
 * The panels by their number: the list, the brief and the code, wherever they stand, and then the others by place. Only
 * the layout counts, never the PR, so a panel that has nothing to show now keeps its number.
 */
const numbered = (l: Layout) => [...Object.keys(CORE), ...PLACES.flatMap((p) => l[p]).filter((id) => !isCore(id))];

/** The key with the number of a panel. None when there is no number left, or when you gave that key to something else. */
export function numberOf(l: Layout, id: string): KeyId | undefined {
  const key = NUMBERS[numbered(l).indexOf(id)];
  return key && !isTaken(key) ? key : undefined;
}
/** The panel behind the key of a number. */
export const panelAt = (l: Layout, key: KeyId | undefined) =>
  key && numbered(l)[NUMBERS.indexOf(key as (typeof NUMBERS)[number])];
