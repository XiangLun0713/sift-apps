import { COMMENTS, LOG } from '../panels/places';

/**
 * What waits in ⌘K until you pin it: its name, and where it then stands. A fact about a PR is never in this list, and
 * neither is what decides about one. Keys work for all of them, pinned or not.
 */
export const TOOLS = {
  views: { name: 'To review and Yours', where: 'Title bar' },
  sync: { name: 'Sync with GitHub', where: 'Title bar' },
  focus: { name: 'Focus mode', where: 'Title bar' },
  keys: { name: 'Keyboard shortcuts', where: 'Title bar' },
  settings: { name: 'Settings', where: 'Title bar and list' },
  steps: { name: 'Previous and next PR', where: 'List' },
  sort: { name: 'Sort', where: 'List' },
  groups: { name: 'Groups', where: 'List' },
  time: { name: 'Time you have', where: 'List' },
  digest: { name: 'Digest', where: 'List of yours' },
  plans: { name: 'Ask before the code', where: 'List' },
  stack: { name: 'Make a stack', where: 'List of yours' },
  layout: { name: 'Layout', where: 'List' },
  pet: { name: 'Pet', where: 'List' },
  checks: { name: 'All checks', where: 'Brief' },
  take: { name: "Claude's take", where: 'Brief' },
  log: { name: 'Check log', where: 'Brief' },
  comments: { name: 'Comments', where: 'Brief' },
  bots: { name: 'Comments by bots', where: 'Brief' },
  commits: { name: 'Commits', where: 'Brief' },
  files: { name: 'Files', where: 'Brief' },
  back: { name: 'Previous place to read', where: 'Code' },
  draft: { name: 'Draft with Claude', where: 'Foot' },
  snooze: { name: 'Snooze', where: 'Foot' },
  handOff: { name: 'Fix in Claude Code', where: 'Foot, on your own PR' },
  github: { name: 'Open on GitHub', where: 'Foot and brief' },
} satisfies Record<string, { name: string; where: string }>;
export type ToolId = keyof typeof TOOLS;
export const TOOL_IDS = Object.keys(TOOLS) as ToolId[];

/** Everything, also what a later Sift adds, or these. */
export type Pins = 'all' | ToolId[];
/** Everything from outside goes through here. Undefined when it says nothing about pins. */
export const cleanPins = (raw: unknown): Pins | undefined =>
  raw === 'all' ? raw : Array.isArray(raw) ? TOOL_IDS.filter((id) => raw.includes(id)) : undefined;
export const isPinned = (pins: Pins, id: ToolId) => pins === 'all' || pins.includes(id);
export function withPin(pins: Pins, id: ToolId, on: boolean): Pins {
  const next = TOOL_IDS.filter((x) => (x === id ? on : isPinned(pins, x)));
  return next.length === TOOL_IDS.length ? 'all' : next;
}
export const pinWords = (pins: Pins) =>
  pins === 'all'
    ? 'Every tool pinned'
    : pins.length
      ? `${pins.length} ${pins.length === 1 ? 'tool' : 'tools'} pinned`
      : 'No tools pinned';

/** The sections of the brief that say nothing on most PRs. Any other section is there because it has something to say. */
export const SECTION_TOOLS: Record<string, ToolId> = { [LOG]: 'log', [COMMENTS]: 'comments' };
/** The buttons that features put at the foot of the list. */
export const STRIP_TOOLS: Record<string, ToolId> = { plans: 'plans', open: 'stack', panels: 'layout', pet: 'pet' };

/** Using a tool from ⌘K this often has ⌘K offer its pin. */
export const OFTEN = 3;
/** How often you used each tool from ⌘K. Null once its pin was offered, so it is offered only once. */
export type Uses = Partial<Record<ToolId, number | null>>;
export const toOffer = (uses: Uses, pins: Pins) =>
  TOOL_IDS.find((id) => (uses[id] ?? 0) >= OFTEN && !isPinned(pins, id));
