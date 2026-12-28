import type { Command } from '../Palette';
import { TOOL_IDS, TOOLS } from './tools';
import type { PinState } from './usePins';

/** The actions of ⌘K, with every tool in one place, each with its pin. One that has nothing to do now is there to pin. */
export function withTools(commands: Command[], pins: PinState): Command[] {
  const tools = TOOL_IDS.map((tool): Command => {
    const { name, where } = TOOLS[tool];
    const { key, menu, run } = commands.find((c) => c.tool === tool) ?? {};
    return { id: `tool ${tool}`, tool, name, note: where, key, menu, run };
  });
  const both: (Command | false)[] = [
    !pins.all && {
      name: 'Pin all tools',
      also: 'show everything as before screen',
      group: 'panel',
      run: () => pins.pinAll(true),
    },
    pins.pins.length > 0 && {
      name: 'Unpin all tools',
      also: 'show less simple calm hide',
      group: 'panel',
      run: () => pins.pinAll(false),
    },
  ];
  const all = both.filter((c) => !!c);
  const last = all.map((c, i) => ({ ...c, line: !i }));
  return [
    ...commands,
    {
      name: 'All tools',
      note: 'pin what you want on screen',
      also: 'everything pins features',
      group: 'go',
      often: !pins.all,
      menu: [...tools, ...last],
    },
    ...all,
  ];
}
