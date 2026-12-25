import type { World } from './world';

export type Call = { command: string; args: Record<string, unknown> };
export type Fake = { world: World; calls: Call[]; fire(event: string, payload?: unknown): void };
declare global {
  interface Window {
    __fake: Fake;
  }
}

/** Runs in the page in place of the Rust side. It must not use anything from outside its own body. */
export function installFake(world: World) {
  type Args = Record<string, unknown> & { pr?: { number: number } };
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
  const saved = sessionStorage.getItem('fake.settings');
  if (saved) world.settings = JSON.parse(saved);
  const all = () => [...world.queue.queue.asked, ...world.queue.queue.mine];
  const answers: Record<string, (args: Args) => unknown> = {
    settings: () => world.settings,
    save_settings: (a) => {
      world.settings = a.next as World['settings'];
      sessionStorage.setItem('fake.settings', JSON.stringify(a.next));
    },
    setup_state: () => world.setup_state,
    sign_in: () => ({ code: 'AB12-CD34', copied: true }),
    learn_from_past: () => 3,
    newer_version: () => null,
    status: () => world.status,
    queue: () => world.queue,
    files: (a) => {
      const pr = a.pr as unknown as { headRefOid: string };
      const known =
        Object.entries(world.files).find(([k]) => k === `${keyOf(pr)}@${pr.headRefOid}`) ??
        Object.entries(world.files).find(([k]) => k.startsWith(`${keyOf(pr)}@`));
      return JSON.stringify(known?.[1] ?? []);
    },
    files_at: (a) =>
      JSON.stringify(Object.entries(world.files).find(([k]) => k === `${keyOf(a.pr)}@${a.oid}`)?.[1] ?? []),
    file_text: () => Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join('\n'),
    brief: () => ({ said: { summary: 'Read just now.', read: [], skim: '', think: 'Fine.', hold: '' }, unread: [] }),
    second_read: () => ({ said: { bugs: [], hold: '' } }),
    stack_brief: () => ({ said: { title: 'A stack', summary: 'Two parts.', start: [], think: 'Fine.' } }),
    left: () => null,
    one: (a) => all().find((p) => keyOf(p) === keyOf(a.pr)) ?? null,
    known_description: () => null,
    description: () => world.description,
    talk: () => world.talk,
    checks: () => world.checks,
    check_log: () => ({ text: '2026-01-06T08:00:01.0Z ##[error]It broke here', cut: false, steps: [] }),
    viewed: (a) => ({ id: `ID${a.pr?.number}`, paths: [] }),
    commits: () => [],
    commit_files: () => [],
    people: () => [{ login: 'kim', name: 'Kim' }],
    find_prs: () => [],
    behind: () => ({ commits: 0, base: 'main', can: false }),
    merge_plan: () => ({
      way: 'direct',
      methods: ['SQUASH'],
      why: [],
      warn: [],
      base: 'main',
      passed: 1,
      failed: [],
      running: [],
      approved: ['kim'],
    }),
    edit_now: () => ({ title: 'My ready change', body: 'Old text', labels: [], asked: [], reviewed: [] }),
    edit_find: () => ({ labels: [], people: [] }),
    edit_save: () => '',
    say: () => '',
    hand_off: () => 'Terminal',
    draft_review: () => ({ comments: [], dropped: [], unread: [] }),
    recheck: (a) => ({
      verdicts: (a.comments as unknown[]).map((_, i) => ({ number: i + 1, holds: true, why: '', line: 0 })),
    }),
  };
  // These change something and answer with nothing.
  for (const quiet of [
    'set_viewed',
    'review',
    'reply',
    'resolve',
    'react',
    'apply_suggestion',
    'rerun',
    'update_branch',
    'merge',
    'set_draft',
    'set_open',
    'learn',
    'install_update',
    'open_tone',
    'check_now',
    'set_waiting',
    'browse',
    'test_alert',
    'set_at_login',
    'stop_sign_in',
  ])
    answers[quiet] = () => null;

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
        if (world.fails[command]) throw world.fails[command];
        if (command in world.answers) return copy(world.answers[command]);
        const answer = answers[command];
        if (!answer) throw `The fake does not know ${command}`;
        return copy(answer(args));
      },
    },
  });
}
