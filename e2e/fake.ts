import { after } from './fake/after';
import { checks } from './fake/checks';
import { clash } from './fake/clash';
import { dock } from './fake/dock';
import { doors } from './fake/doors';
import { drafting } from './fake/drafting';
import { guess } from './fake/guess';
import { judgement } from './fake/judgement';
import { links } from './fake/links';
import { market } from './fake/market';
import { menus } from './fake/menus';
import { open } from './fake/open';
import { own } from './fake/own';
import { pet } from './fake/pet';
import { places } from './fake/places';
import { plans } from './fake/plans';
import { plugins } from './fake/plugins';
import { puzzle } from './fake/puzzle';
import { questions } from './fake/questions';
import { queue } from './fake/queue';
import { reading } from './fake/reading';
import { report } from './fake/report';
import { repos } from './fake/repos';
import { search } from './fake/search';
import { sift } from './fake/sift';
import { solid } from './fake/solid';
import { stack } from './fake/stack';
import { talking } from './fake/talking';
import { terminal } from './fake/terminal';
import { updates } from './fake/updates';
import { uses } from './fake/uses';
import { weigh } from './fake/weigh';
import { work } from './fake/work';
import type { World } from './world';

export type Call = { command: string; args: Record<string, unknown> };
export type Fake = { world: World; calls: Call[]; fire(event: string, payload?: unknown): void };
declare global {
  interface Window {
    __fake: Fake;
  }
}

type Args = Record<string, unknown> & { pr?: { number: number } };
/** `send` says something through a channel that the page gave along with a command. */
type Tools = { keyOf(pr: unknown): string; send(channel: unknown, message: unknown): void };
/** The answers of one feature. Each part runs in the page, so it must not use anything from outside its own body. */
export type Part = (world: World, tools: Tools) => Record<string, (args: Args) => unknown>;

const PARTS: Part[] = [
  after,
  checks,
  clash,
  doors,
  drafting,
  guess,
  judgement,
  links,
  market,
  menus,
  open,
  own,
  pet,
  places,
  plans,
  plugins,
  puzzle,
  questions,
  queue,
  reading,
  report,
  repos,
  search,
  sift,
  dock,
  solid,
  stack,
  talking,
  terminal,
  updates,
  uses,
  weigh,
  work,
];
/** What a page runs before it loads, so that it talks to a made-up Rust side. */
export const fakeScript = (world: World) =>
  `(${install})(${JSON.stringify(world)}, [${PARTS.map((p) => `(${p})`).join(', ')}])`;

/** Runs in the page in place of the Rust side. It must not use anything from outside its own body either. */
function install(world: World, parts: Part[]) {
  const calls: Call[] = [];
  const listeners = new Map<number, { event: string; run: (e: unknown) => void }>();
  const callbacks = new Map<number, (e: unknown) => void>();
  let next = 0;
  const copy = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  const keyOf = (pr: unknown) => {
    const p = pr as {
      repository?: { name: string; owner: { login: string } };
      owner?: string;
      repo?: string;
      number: number;
    };
    return p.repository
      ? `${p.repository.owner.login}/${p.repository.name}#${p.number}`
      : `${p.owner}/${p.repo}#${p.number}`;
  };
  const sent = new Map<number, number>();
  const send = (channel: unknown, message: unknown) => {
    const { id } = channel as { id: number };
    const index = sent.get(id) ?? 0;
    sent.set(id, index + 1);
    callbacks.get(id)!({ index, message });
  };
  const answers = Object.assign({}, ...parts.map((part) => part(world, { keyOf, send }))) as ReturnType<Part>;

  window.__fake = {
    world,
    calls,
    fire: (event, payload = null) => {
      for (const l of listeners.values()) if (l.event === event) l.run({ event, payload, id: 1 });
    },
  };
  Object.assign(window, {
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    __TAURI_INTERNALS__: {
      transformCallback: (run: (e: unknown) => void) => {
        callbacks.set(++next, run);
        return next;
      },
      invoke: async (command: string, args: Args = {}) => {
        if (command === 'plugin:event|listen') {
          const id = args.handler as number;
          listeners.set(id, { event: args.event as string, run: callbacks.get(id)! });
          return id;
        }
        if (command.startsWith('plugin:')) return null;
        calls.push({ command, args: copy(args) });
        const { [command]: ms } = world.slow;
        if (ms) await new Promise((done) => setTimeout(done, ms));
        if (world.fails[command]) throw world.fails[command];
        if (command in world.answers) return copy(world.answers[command]);
        const answer = answers[command];
        if (!answer) throw `The fake does not know ${command}`;
        return copy(await answer(args));
      },
    },
  });
}
