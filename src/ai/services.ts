import type { Config } from '../config';

export type ServiceId = 'claude' | 'codex' | 'gemini' | 'grok';
/** What you give to a service as one thing. The same names as `Job` in Rust. */
export type JobId = 'read' | 'review' | 'search' | 'write' | 'learn' | 'fix';
/** The same fields as `Chosen` in Rust. */
export type Ai = {
  connected: ServiceId[];
  by: Partial<Record<JobId, ServiceId>>;
  /** A model you named yourself. Without one the service picks. */
  models: Partial<Record<ServiceId, string>>;
};

type Service = {
  name: string;
  /** The program on your Mac that it goes through. */
  program: string;
  /** Who gets what is sent. */
  company: string;
  site: string;
  signIn: string;
  /** It can read all the code around a change, and only read it. */
  code?: true;
  /** What it leaves behind on your Mac, when that is something. */
  keeps?: string;
};
/** In the order of their names, because none of them is the usual one. */
export const SERVICES: Record<ServiceId, Service> = {
  claude: {
    name: 'Claude',
    program: 'Claude Code',
    company: 'Anthropic',
    site: 'https://claude.com/claude-code',
    signIn: 'claude auth login',
    code: true,
  },
  codex: {
    name: 'Codex',
    program: 'Codex',
    company: 'OpenAI',
    site: 'https://developers.openai.com/codex/cli',
    signIn: 'codex login',
  },
  gemini: {
    name: 'Gemini',
    program: 'Gemini CLI',
    company: 'Google',
    site: 'https://geminicli.com',
    signIn: 'gemini',
    keeps: '~/.gemini',
  },
  grok: {
    name: 'Grok',
    program: 'Grok',
    company: 'xAI',
    site: 'https://docs.x.ai/build/overview',
    signIn: 'grok login',
    keeps: '~/.grok',
  },
};
export const EVERY = Object.keys(SERVICES) as ServiceId[];

export const JOBS: Record<JobId, { name: string; does: string; note: string; sends: string }> = {
  read: {
    name: 'Read pull requests',
    does: 'reads',
    note: 'Summaries, places to look, and questions',
    sends: 'the text, comments and changed code of pull requests, and what you told Sift you care about',
  },
  review: {
    name: 'Draft a review',
    does: 'drafts reviews',
    note: 'Reads the whole repository, not only the change',
    sends: 'any code of that repository, how you write, and what you care about',
  },
  search: {
    name: 'Search in your words',
    does: 'searches',
    note: 'Gets your question and names, and no code',
    sends: 'what you type there, and names from your list',
  },
  write: {
    name: 'Write a new pull request',
    does: 'writes',
    note: 'Its title and description',
    sends: 'the text and the changed code of the one you open',
  },
  learn: {
    name: 'Learn from your reviews',
    does: 'learns',
    note: 'What you kept, changed and dropped',
    sends: 'the comments that were drafted for you, and what you did with them',
  },
  fix: {
    name: 'Fix it with you',
    does: 'fixes',
    note: 'Opens in your own checkout, where you talk to it',
    sends: 'the address of the pull request and what holds it up, and then what you let it read',
  },
};
export const EACH = Object.keys(JOBS) as JobId[];

export const can = (id: ServiceId, job: JobId) => job !== 'review' || !!SERVICES[id].code;

/** Before there was a choice it was Claude, so that stands until you were asked. */
const BEFORE: Ai = {
  connected: ['claude'],
  by: Object.fromEntries(EACH.map((job) => [job, 'claude'])),
  models: {},
};
export const NONE: Ai = { connected: [], by: {}, models: {} };
export const aiOf = (config: Pick<Config, 'ai'>): Ai => config.ai ?? BEFORE;

/** Who does this, or nobody. */
export function whoDoes({ connected, by }: Ai, job: JobId): ServiceId | undefined {
  const id = by[job];
  return id && connected.includes(id) ? id : undefined;
}
/** Who could do it, among those you connected. */
export const whoCan = ({ connected }: Ai, job: JobId) => EVERY.filter((id) => connected.includes(id) && can(id, job));

/** What it would take, once you connect it. */
export const takes = (ai: Ai, id: ServiceId) => EACH.filter((job) => !whoDoes(ai, job) && can(id, job));
/** It takes what nobody does yet. What another one does stays there. */
export function connect(ai: Ai, id: ServiceId): Ai {
  return {
    ...ai,
    connected: [...ai.connected.filter((x) => x !== id), id],
    by: { ...ai.by, ...Object.fromEntries(takes(ai, id).map((job) => [job, id])) },
  };
}
/** What it did is done by nobody then, because only you say who else may get it. */
export function disconnect(ai: Ai, id: ServiceId): Ai {
  const { [id]: _, ...models } = ai.models;
  const by = Object.entries(ai.by).filter(([, who]) => who !== id);
  return { connected: ai.connected.filter((x) => x !== id), by: Object.fromEntries(by), models };
}
export const give = (ai: Ai, job: JobId, id: ServiceId): Ai => ({ ...ai, by: { ...ai.by, [job]: id } });
/** Everything it can do, and nothing it cannot. */
export const giveAll = (ai: Ai, id: ServiceId): Ai =>
  EACH.filter((job) => can(id, job)).reduce((a, job) => give(a, job, id), ai);
export const named = (ai: Ai, id: ServiceId, model: string): Ai => ({ ...ai, models: { ...ai.models, [id]: model } });

/** Whether Sift may ask for this now. */
export const asks = (config: Pick<Config, 'ai' | 'reading'>, job: JobId) =>
  config.reading !== 'off' && !!whoDoes(aiOf(config), job);

/** Whether an AI reads anything for you. */
export const readsNow = (config: Pick<Config, 'ai' | 'reading'>) => asks(config, 'read');

let now = BEFORE;
/** From now on these are the names in every sentence, as `applyKeys` does for the keys. */
export const applyAi = (ai: Ai) => {
  now = ai;
};
/** The name of who does this, to say in a sentence. */
export const by = (job: JobId) => {
  const id = whoDoes(now, job);
  return id ? SERVICES[id].name : 'AI';
};
/** The program that opens in your checkout. */
export const fixer = () => {
  const id = whoDoes(now, 'fix');
  return id ? SERVICES[id].program : 'your AI';
};
/** The model you named for who does this. */
export const ownModel = (job: JobId) => now.models[whoDoes(now, job) ?? 'claude'] ?? '';
/** Why nothing is asked, in one line. */
export const why = (job: JobId) =>
  whoDoes(now, job) ? `${by(job)} is off in Settings` : 'No AI service does this yet. Choose one in Settings';
/** On words by an AI, which look different, for whoever hears them. */
export const spoken = (job: JobId = 'read') => ({ role: 'note', 'aria-label': by(job) }) as const;
/** Who gets what is read, by name. */
export const reader = (ai: Ai) => {
  const id = whoDoes(ai, 'read');
  return id ? SERVICES[id].name : 'nobody yet';
};
/** All you connected, as people say it: “Claude and Codex”. */
export const everyone = (ai: Ai) =>
  new Intl.ListFormat('en-GB').format(EVERY.filter((id) => ai.connected.includes(id)).map((id) => SERVICES[id].name));
