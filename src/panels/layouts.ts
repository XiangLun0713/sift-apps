import { COMMENTS, LOG, STACK } from './places';

type Layout = { name: string; about: string; side?: string };
/** Today comes first, because it is what a new user sees. `side` is the section that has a place of its own. */
export const LAYOUTS = {
  today: { name: 'Today', about: 'List, brief and code' },
  fast: { name: 'Fast lane', about: 'The brief over the code' },
  deep: { name: 'Deep read', about: 'The code first, the brief on the right' },
  red: { name: 'Broken build', about: 'The check log beside the code', side: LOG },
  stack: { name: 'Stack walk', about: 'The stack over the brief', side: STACK },
  talk: { name: 'Conversation', about: 'The comments over the brief', side: COMMENTS },
  corner: { name: 'Small corner', about: 'One part at a time', side: COMMENTS },
} satisfies Record<string, Layout>;
export type LayoutId = keyof typeof LAYOUTS;
export const LAYOUT_IDS = Object.keys(LAYOUTS) as LayoutId[];

/** What Small corner shows, one at a time. */
export const TABS = { brief: 'Brief', code: 'Code', talk: 'Comments' } as const;
export type Tab = keyof typeof TABS;

export const sideOf = (id: LayoutId): string | null => (LAYOUTS[id] as Layout).side ?? null;
