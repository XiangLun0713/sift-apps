import type { Part } from '../fake';

type Plugin = { name: string; code: string; problem: string | null };
/** Kept for the session, as the folder is. A made-up plugin says how much it saw, unless its code tells another story. */
export const plugins: Part = (world, { keyOf }) => {
  const read = () => JSON.parse(sessionStorage.getItem('fake.plugins') ?? '[]') as Plugin[];
  const write = (all: Plugin[]) => sessionStorage.setItem('fake.plugins', JSON.stringify(all));
  type Asked = { number: number; commit: string; title: string };
  const run = (code: string, pr: Asked) => {
    if (code.includes('while (true)'))
      return { problem: 'Stopped, because it took too long. A plugin gets half a second.' };
    if (code.includes('=> []')) return { parts: [] };
    const files = world.files[`${keyOf(pr)}@${pr.commit}`] ?? [];
    const added = files.flatMap((f) => (f.patch ?? '').split('\n').filter((l) => l.startsWith('+')));
    return {
      parts: [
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
    };
  };
  return {
    plugins: () => ({
      yours: read(),
      examples: ['Count files', 'Stay quiet'].map((name, i) => ({
        name,
        code: i ? 'pr => []' : 'pr => [{ big: pr.files.length }]',
        problem: null,
      })),
    }),
    save_plugin: (a) => {
      const { name, code, was } = a as unknown as { name: string; code: string; was: string | null };
      const old = read().find((p) => p.name === name);
      if (was === null && old) throw `There is already a plugin called “${name}”. Choose another name.`;
      if (was !== null && old?.code !== was) throw `The file of “${name}” has changed since you opened it.`;
      write([...read().filter((p) => p.name !== name), { name, code, problem: null }]);
      return null;
    },
    remove_plugin: (a) => {
      write(read().filter((p) => p.name !== a.name));
      return null;
    },
    run_plugin: (a) => {
      const said = run(a.code as string, a.pr as unknown as Asked);
      if ('problem' in said) throw said.problem;
      return said.parts;
    },
    // One with "slow" in its code gets through two PRs before the round is over.
    run_plugin_on_all: (a) => {
      const code = a.code as string;
      return (a.prs as Asked[]).map((pr, i) => (code.includes('slow') && i > 1 ? null : run(code, pr)));
    },
    open_plugins: () => null,
  };
};
