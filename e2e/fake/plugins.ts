import type { Part } from '../fake';

type Plugin = { name: string; code: string; problem: string | null };
/** Kept for the session, as the folder is. A made-up plugin says how much it saw, unless its code tells another story. */
export const plugins: Part = () => {
  const read = () => JSON.parse(sessionStorage.getItem('fake.plugins') ?? '[]') as Plugin[];
  const write = (all: Plugin[]) => sessionStorage.setItem('fake.plugins', JSON.stringify(all));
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
      const { code, seen } = a as unknown as { code: string; seen: { title: string; files: { added: string[] }[] } };
      if (code.includes('while (true)')) throw 'Stopped, because it took too long. A plugin gets half a second.';
      if (code.includes('=> []')) return [];
      return [
        { big: String(seen.files.length), label: 'files' },
        { text: `<b>${seen.title}</b>` },
        { list: seen.files.flatMap((f) => f.added).slice(0, 20), more: 3 },
        {
          bars: [
            ['One', 4],
            ['Two', 2],
          ],
          more: 0,
        },
      ];
    },
    open_plugins: () => null,
  };
};
