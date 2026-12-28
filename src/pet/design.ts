/** How the pets are drawn and move. `new` has to be chosen. */
export type Design = 'classic' | 'new';
export const cleanDesign = (raw: unknown): Design => (raw === 'new' ? 'new' : 'classic');
