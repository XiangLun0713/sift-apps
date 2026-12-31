import type { Door } from '../api';

type Known = { name: string; company: string; command?(start: string): string };
/** The AIs Sift knows how to connect. You can add any other by name. */
const KNOWN: Known[] = [
  { name: 'Claude Code', company: 'Anthropic', command: (start) => `claude mcp add --scope user sift -- ${start}` },
  { name: 'Codex', company: 'OpenAI', command: (start) => `codex mcp add sift -- ${start}` },
  { name: 'Gemini CLI', company: 'Google', command: (start) => `gemini mcp add --scope user sift ${start}` },
  { name: 'Grok', company: 'xAI', command: (start) => `grok mcp add sift -- ${start}` },
];
const known = (name: string) => KNOWN.find((k) => k.name.toLowerCase() === name.toLowerCase());
/** Who gets what this AI reads. */
export const companyOf = (name: string) => known(name)?.company ?? 'the company behind it';

const quoted = (word: string) => (/^[\w./-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`);

/** What to paste, and where. An AI Sift does not know gets the settings most of them read. */
export function connect(program: string, { name, key }: Pick<Door, 'name' | 'key'>): { where: string; text: string } {
  const command = known(name)?.command;
  if (command) {
    // Gemini reads what starts with a dash as its own, unless two dashes stand before it.
    const flag = name === 'Gemini CLI' ? '-- --mcp' : '--mcp';
    return { where: 'Paste this in Terminal once.', text: command(`${quoted(program)} ${flag} ${key}`) };
  }
  const text = JSON.stringify({ mcpServers: { sift: { command: program, args: ['--mcp', key] } } }, null, 2);
  return { where: 'Add this to its settings for MCP servers.', text };
}

const has = (name: string) => (d: Door) => d.name.toLowerCase() === name.toLowerCase();
/** One Sift knows, on or off. */
export const doorOf = (all: Door[], name: string): Door =>
  all.find(has(name)) ?? { name, owners: [], code: false, key: '', seen: null, kept: 0, dropped: 0 };
/** Those you added yourself. */
export const others = (all: Door[]) => all.filter((d) => !known(d.name));
