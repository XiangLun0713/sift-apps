import { COMMENTS, LOG } from '../panels/places';

/**
 * What a review can do without, and where it is on the calm screen: in the ⋯ over the list, in the ⋯ of the PR, behind the
 * line of facts, or always there. Its action in ⌘K names it, so ⌘K finds it too, and its key works anywhere. A warning is
 * never in this list, and neither is what decides about a PR.
 */
export const TOOLS = {
  sort: 'list',
  groups: 'list',
  time: 'list',
  sync: 'list',
  digest: 'list',
  stack: 'list',
  plans: 'list',
  layout: 'list',
  pet: 'list',
  keys: 'list',
  settings: 'list',
  checks: 'facts',
  log: 'facts',
  comments: 'facts',
  bots: 'facts',
  commits: 'facts',
  files: 'facts',
  take: 'facts',
  gone: 'pr',
  draft: 'pr',
  snooze: 'pr',
  handOff: 'pr',
  github: 'pr',
  focus: 'always',
  views: 'always',
  steps: 'always',
  back: 'always',
} satisfies Record<string, 'list' | 'facts' | 'pr' | 'always'>;
export type ToolId = keyof typeof TOOLS;
export const TOOL_IDS = Object.keys(TOOLS) as ToolId[];
export const toolsAt = (at: 'list' | 'pr') => TOOL_IDS.filter((id) => TOOLS[id] === at);

/** The sections of the brief that say nothing on most PRs. Any other section is there because it has something to say. */
export const SECTION_TOOLS: Record<string, ToolId> = { [LOG]: 'log', [COMMENTS]: 'comments' };
/** The buttons that features put at the foot of the list. */
export const STRIP_TOOLS: Record<string, ToolId> = { plans: 'plans', open: 'stack', panels: 'layout', pet: 'pet' };

/**
 * What a workspace and its code say about the screen. The list is from when single tools could be pinned, and counts as
 * the calm screen. Undefined when it says nothing.
 */
export type Screen = 'all' | string[];
export const cleanScreen = (raw: unknown): Screen | undefined =>
  raw === 'all' ? raw : Array.isArray(raw) ? [] : undefined;
export const screenWords = (screen: Screen) => (screen === 'all' ? 'Everything on screen' : 'The calm screen');
