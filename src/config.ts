import type { Ai, ServiceId } from './ai/services';
import type { Hear } from './hear/hear';
import { type RiskRules, RULES } from './risk';
import type { Times } from './times/times';

export type Reading = 'all' | 'opened' | 'off';
export type TagStyle = 'letters' | 'words' | 'none';
/** The same fields as `Config` in Rust. */
export type Config = {
  /** Once you have chosen repositories, only the owners of those. */
  owners: string[];
  /** The repositories Sift may touch, as `owner/name`. Null until you were asked, and then all of `owners` count. */
  repos: string[] | null;
  reading: Reading;
  /** The AI services you connected, and which of them does what. Null until you were asked. */
  ai: Ai | null;
  tags: TagStyle;
  about: string;
  language: string;
  /** The folder with your projects, such as `~/code`. */
  code: string;
  /** More of them. */
  folders: string[];
  /** Your own copy of a repository, by `owner/name`, for when Sift finds none or several. */
  copies: Record<string, string>;
  risk: RiskRules | null;
  /** A terminal in Sift. Off until you turn it on. */
  terminal: boolean;
  /** The GitHub account of a service of your own that reviews PRs. Empty when you have none. */
  service: string;
  /** When Sift checks GitHub by itself. */
  sync: Times;
  /** Whether GitHub's own notifications tell Sift what to look at in between, and which of them alert you. */
  hear: Hear;
  /** Whether you may send things of your own in to the marketplace, where everyone can read them. */
  send: boolean;
  /** Whether Sift may join PRs into one stack on GitHub. Off until that was tried on a real repository. */
  stacks: boolean;
};
export type Tool = 'ready' | 'missing' | 'out';
/** `owners` holds your organisations first, then your own account. */
export type SetupState = {
  gh: Tool;
  ai: { id: ServiceId; state: Tool }[];
  login: string;
  owners: string[];
  problem: string;
};

export const READING: Record<Reading, { name: string; note: string }> = {
  all: {
    name: 'Every PR',
    note: 'Each PR in your lists is read once, and again after a push. Questions about a riskier PR follow when you open it.',
  },
  opened: {
    name: 'When I open it',
    note: 'A PR is read when you open it, in about 20 seconds. Questions follow for a riskier one.',
  },
  off: {
    name: 'Off',
    note: 'Nothing is sent to an AI, unless you open one yourself to fix a PR. Lists, diffs, reviews, checks and merging still work.',
  },
};
export const rulesOf = (c: Config): RiskRules => c.risk ?? RULES;

export const toggled = (all: string[], one: string) =>
  all.includes(one) ? all.filter((x) => x !== one) : [...all, one];

export type Rule = { label: string; path: string };
/** What is wrong with a rule, or null. An empty one is still being written. */
export function wrongRule({ label, path }: Rule): string | null {
  if (!label.trim() && !path.trim()) return null;
  if (!label.trim()) return 'Give it a name';
  if (!path.trim()) return 'Say which paths it is for';
  try {
    new RegExp(path);
    return null;
  } catch {
    return 'This is not a valid expression';
  }
}
/** The rules to save, or null while one of them is wrong. */
export function rulesToSave(all: Rule[]): Rule[] | null {
  if (all.some(wrongRule)) return null;
  return all.map((r) => ({ label: r.label.trim(), path: r.path.trim() })).filter((r) => r.label);
}

/** PRs used to be stored without their owner. Settings from then get the first one. */
export function withOwner(text: string, owner: string): string {
  return text.replace(/"([\w.-]+#\d+(?:[|@][^"]*)?)":/g, (_, key: string) => `"${owner}/${key}":`);
}
