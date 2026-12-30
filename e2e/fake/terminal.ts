import type { Part } from '../fake';

/**
 * A made-up shell. It writes back what you type, and knows a few commands: `sleep` runs until ⌃C, `git switch`
 * changes the branch, `say` tells the terminal itself something, and `exit` ends it.
 */
export const terminal: Part = (world, { send }) => {
  const t = world.terminal;
  type Shell = { out: unknown; line: string; runs: string; branch: string };
  const shells = new Map<number, Shell>();
  let [news, last] = [undefined as unknown, 0];
  const tell = () => {
    if (news) send(news, { kind: 'now', shows: t.shows, look: t.look, here: t.here });
  };
  addEventListener('made-up terminal', tell);
  addEventListener('made-up line', (e) => news && send(news, { kind: 'type', ...(e as CustomEvent).detail }));
  const say = (s: Shell, text: string) => send(s.out, new TextEncoder().encode(text).buffer);
  const ask = (s: Shell) => say(s, 'robin web % ');
  const run = (s: Shell, id: number) => {
    const line = s.line;
    s.line = '';
    say(s, '\r\n');
    if (line === 'exit') {
      shells.delete(id);
      return send(news, { kind: 'ended', id });
    }
    if (line.startsWith('sleep')) {
      s.runs = 'sleep';
      return;
    }
    if (line.startsWith('git switch ')) s.branch = line.slice(11);
    else if (line.startsWith('say ')) say(s, `\u001b]${line.slice(4)}\u0007made-up link\u001b]8;;\u0007\r\n`);
    else if (line) say(s, `${line}: made-up answer\r\n`);
    ask(s);
  };
  return {
    stand_terminal: () => null,
    go_to_terminal: () => null,
    type_in_terminal: () => null,
    terminal_hear: (a) => {
      news = a.out;
      tell();
    },
    terminal_look: () => null,
    terminal_start: (a) => {
      const place = a.own ? t.here!.own! : t.here!.yours!;
      const shell = { out: a.out, line: '', runs: '', branch: place.branch };
      shells.set(++last, shell);
      t.says = (text) => say(shell, text);
      ask(shell);
      return {
        id: last,
        repo: t.here!.repo,
        author: a.own ? t.here!.author : null,
        known: !a.own || t.here!.known,
        ...place,
      };
    },
    terminal_write: (a) => {
      const id = a.id as number;
      for (const c of a.text as string) {
        const s = shells.get(id);
        if (!s) throw 'The shell is closed';
        if (c === '\u0003') {
          [s.runs, s.line] = ['', ''];
          say(s, '^C\r\n');
          ask(s);
        } else if (c === '\r' && !s.runs) run(s, id);
        else if (!s.runs) {
          s.line += c;
          say(s, c);
        }
      }
    },
    terminal_size: () => null,
    terminal_took: () => null,
    terminal_branch: (a) => shells.get(a.id as number)!.branch,
    terminal_runs: (a) => [shells.get(a.id as number)!.runs].filter(Boolean),
    terminal_end: (a) => {
      const s = shells.get(a.id as number)!;
      if (s.runs && !a.sure) return [s.runs];
      shells.delete(a.id as number);
      return [];
    },
    terminal_pass: () => null,
  };
};
