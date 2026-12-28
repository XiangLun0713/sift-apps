export type Theme = 'light' | 'dark';
/** What you chose. `system` is the same as this Mac. */
export type Choice = Theme | 'system';

/** Someone who never chose has dark, as before there was a choice. */
export const cleanChoice = (x: unknown): Choice => (x === 'light' || x === 'system' ? x : 'dark');
export const themeOf = (choice: Choice, mac: Theme): Theme => (choice === 'system' ? mac : choice);
