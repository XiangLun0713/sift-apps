import { SERVICES } from '../ai/services';
import type { Checked, Crash } from '../api';
import type { Config } from '../config';
import { isPage, isRow } from '../shell/slots';

/** Where a report goes. Written here, so nothing else can say where. */
export const ISSUES = 'https://github.com/XiangLun0713/sift-apps/issues/new';
/** GitHub refuses an address of about 8,000 characters, and a sign-in on the way makes it longer. */
export const LONGEST = 6000;

/** The screens a report can name. What is not on this list is only called another page, so no name of yours gets in. */
const PAGES = [
  'settings/appearance',
  'settings/sync',
  'settings/risk',
  'settings/comments',
  'pet/pet',
  'keyboard/keys',
  'news/news',
  'allowed/repositories',
  'places/folders',
  'judgement/judge',
  'own/given',
  'doors/services',
  'plugins/plugins',
  'market/market',
  'terminal/terminal',
  'links/page',
  'report/check',
];
const SCREENS = ['pull-request', 'stack', 'row', 'other-page', 'nothing', ...PAGES];
/** The name of a screen in the code, and never which PR or stack it shows. */
export function placeOf(selected: string | null): string {
  if (!selected) return 'nothing';
  if (isPage(selected)) {
    const page = selected.slice('page:'.length);
    return PAGES.includes(page) ? page : 'other-page';
  }
  if (isRow(selected)) return 'row';
  return selected.startsWith('stack:') ? 'stack' : 'pull-request';
}

/** The switches a report can name, and whether each is on. Never what was typed in one. */
export const switchesOf = (c: Config, atLogin: boolean) =>
  Object.entries({
    'ai-every-pr': c.reading === 'all',
    'ai-when-opened': c.reading === 'opened',
    terminal: c.terminal,
    'own-service': !!c.service,
    'send-to-marketplace': c.send,
    'start-at-login': atLogin,
  })
    .filter(([, on]) => on)
    .map(([id]) => id);

/** The file of the page an error was in, when it is one of Sift's own. */
export function ownFile(address: string, page: { protocol: string; host: string }): string {
  const home = `${page.protocol}//${page.host}/`;
  const file = address.startsWith(home) ? address.slice(home.length) : '';
  return /^[a-z0-9-]+\.js$/.test(file) ? file : '';
}

const VERSION = /^[\d.]{1,20}$/;
const version = (v: string | null | undefined) => (v && VERSION.test(v) ? v : 'not found');
const isOwn = (file: string) => /^(?:src\/[a-z0-9_/]+\.rs|[a-z0-9-]+\.js)$/.test(file);
/** Where a crash was, in words. What is not a place in Sift's code is not repeated. */
export function whereOf({ file, line, column }: Crash) {
  if (!isOwn(file)) return "outside Sift's own code";
  return `${file}, line ${Number(line)}, column ${Number(column)}`;
}

/** What stood on the screen: its name, and the drawing. */
export type Seen = { place: string; drawing: string };
export type Line = { id: string; text: string };
type Known = { sift: string; found: Checked | null; switches: string[]; seen: Seen; crash: Crash | null };
/** All that a report can hold. A new fact has to be written here first. */
export function linesOf({ sift, found, switches, seen, crash }: Known): Line[] {
  const at = crash ? crash.place : seen.place;
  return [
    ...(crash ? [{ id: 'crash', text: `${crash.stopped ? 'Stopped' : 'Went wrong'} at: ${whereOf(crash)}` }] : []),
    { id: 'sift', text: `Sift: ${version(crash ? crash.version : sift)}` },
    { id: 'macos', text: `macOS: ${version(found?.macos)}` },
    { id: 'processor', text: `Processor: ${found?.processor === 'x86_64' ? 'x86_64' : 'aarch64'}` },
    { id: 'place', text: `Open: ${SCREENS.includes(at) ? at : 'not known'}` },
    { id: 'gh', text: `GitHub CLI: ${version(found?.gh)}` },
    { id: 'git', text: `Git: ${version(found?.git)}` },
    ...(found?.ai ?? []).map((a) => ({ id: a.id, text: `${SERVICES[a.id].program}: ${version(a.version)}` })),
    { id: 'switches', text: `Switched on: ${switches.join(', ') || 'nothing'}` },
    // The window as it is now says nothing about an earlier crash.
    ...(!crash && seen.drawing ? [{ id: 'drawing', text: seen.drawing }] : []),
  ];
}

export type Issue = { title: string; body: string };
/** The whole text on GitHub: your own words first, then the lines you left in. */
export function issueOf(lines: Line[], words: string): Issue {
  const crash = lines.some((l) => l.id === 'crash');
  const facts = lines.filter((l) => l.id !== 'drawing').map((l) => `- ${l.text}`);
  const drawing = lines.find((l) => l.id === 'drawing');
  return {
    title: crash ? 'Something went wrong in Sift' : 'A problem in Sift',
    body: [words.trim(), facts.join('\n'), drawing ? `\`\`\`\n${drawing.text}\n\`\`\`` : '']
      .filter(Boolean)
      .join('\n\n'),
  };
}
/** The address that opens a new issue with this text. `over` is how much too long it is: it is never cut. */
export function addressOf({ title, body }: Issue) {
  const address = `${ISSUES}?${new URLSearchParams({ title, body })}`;
  return { address, over: Math.max(0, address.length - LONGEST) };
}
