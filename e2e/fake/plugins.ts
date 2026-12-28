import type { Part } from '../fake';

type Plugin = {
  name: string;
  source: string;
  code: string;
  state: 'checked' | 'unchecked' | 'elsewhere';
  fills: string[];
  problem: string | null;
};
/**
 * Kept for the session, as the folder is. A made-up plugin says how much it saw, unless its code tells another story:
 * `fills: [...]` names its places, and a comment `says {...}` holds what it adds, by the number of the PR or for `all`.
 */
export const plugins: Part = (world, { keyOf }) => {
  /** One without a source is from before there were types. */
  type Kept = { name: string; source?: string; code: string; state?: Plugin['state'] };
  const read = () => JSON.parse(sessionStorage.getItem('fake.plugins') ?? '[]') as Kept[];
  const write = (all: Kept[]) => sessionStorage.setItem('fake.plugins', JSON.stringify(all));
  type Asked = { number: number; commit: string; title: string };
  const fillsOf = (code: string) =>
    code
      .match(/fills: \[([^\]]*)\]/)?.[1]!
      .split(',')
      .map((w) => w.trim().slice(1, -1)) ?? ['panel'];
  const run = (code: string, pr: Asked) => {
    if (code.includes('while (true)'))
      return { problem: 'Stopped, because it took too long. A plugin gets half a second.' };
    const none = { panel: [], brief: [], comments: [], log: [], list: [], code: [], problems: [] };
    const adds = (what: object) => ({ adds: { fills: fillsOf(code), ...none, ...what } });
    const says = code.match(/\/\* says (.*) \*\//s);
    if (says) {
      const by = JSON.parse(says[1]!) as Record<string, object>;
      return adds(by[pr.number] ?? by.all ?? {});
    }
    if (code.includes('=> []')) return adds({});
    const files = world.files[`${keyOf(pr)}@${pr.commit}`] ?? [];
    const added = files.flatMap((f) => (f.patch ?? '').split('\n').filter((l) => l.startsWith('+')));
    return adds({
      panel: [
        { big: String(files.length), label: 'files' },
        { text: `<b>${pr.title}</b>` },
        { list: added.slice(0, 20).map((l) => l.slice(1)), more: 3 },
        {
          bars: [
            ['One', 4],
            ['Two', 2],
          ],
          more: 0,
        },
      ],
    });
  };
  /** Lost when Sift starts again, as in Rust. */
  const givenUp = new Set<string>();
  const TOO_LONG = 3;
  const GAVE_UP = { problem: 'Sift no longer runs it ahead of time.', gaveUp: true };
  return {
    plugins: () => ({
      yours: read().map((p): Plugin => ({
        name: p.name,
        source: p.source ?? p.code,
        code: p.code,
        state: p.state ?? (p.source === undefined ? 'unchecked' : 'checked'),
        fills: p.code ? fillsOf(p.code) : [],
        problem: null,
      })),
      examples: ['Count files', 'Stay quiet'].map((name, i): Plugin => ({
        name,
        source: i ? '() => []' : '(pr) => [{ big: pr.files.length }]',
        code: i ? '() => []' : '(pr) => [{ big: pr.files.length }]',
        state: 'checked',
        fills: ['panel'],
        problem: null,
      })),
      moved: ['Missing tests', 'Clock watch'].map((name): Plugin => ({
        ...{ name, source: '(pr) => [{ big: pr.files.length }]', code: '(pr) => [{ big: pr.files.length }]' },
        ...{ state: 'checked', fills: ['panel'], problem: null },
      })),
    }),
    save_plugin: (a) => {
      const { name, source, code, was } = a as unknown as Record<'name' | 'source' | 'code', string> & {
        was: string | null;
      };
      const old = read().find((p) => p.name === name);
      if (was === null && old) throw `There is already a plugin called “${name}”. Choose another name.`;
      if (was !== null && (old?.source ?? old?.code) !== was)
        throw `The file of “${name}” has changed since you opened it.`;
      const done = () => {
        write([...read().filter((p) => p.name !== name), { name, source, code }]);
        return null;
      };
      // One with "late" in its code takes three seconds, as it does to run.
      return code.includes('late') ? new Promise((end) => setTimeout(() => end(done()), 3_000)) : done();
    },
    bring_back_plugin: (a) => {
      const { name, source, code, state } = a as unknown as Required<Kept>;
      write([...read(), { name, code, ...(state === 'unchecked' ? {} : { source, state }) }]);
      return null;
    },
    remove_plugin: (a) => {
      write(read().filter((p) => p.name !== a.name));
      return null;
    },
    run_plugin: (a) => {
      const said = run(a.code as string, a.pr as unknown as Asked);
      if ('problem' in said) throw said.problem;
      // One with "late" in its code takes three seconds.
      return (a.code as string).includes('late')
        ? new Promise((done) => setTimeout(() => done(said.adds), 3_000))
        : said.adds;
    },
    // One with "slow" in its code gets through two PRs before the round is over.
    run_plugin_on_all: (a) => {
      const code = a.code as string;
      let slow = 0;
      return (a.prs as Asked[]).map((pr, i) => {
        if (givenUp.has(code)) return GAVE_UP;
        if (code.includes('slow') && i > 1) return null;
        const said = run(code, pr);
        slow = 'problem' in said ? slow + 1 : 0;
        if (slow < TOO_LONG) return said;
        givenUp.add(code);
        return GAVE_UP;
      });
    },
    open_plugins: () => null,
  };
};
