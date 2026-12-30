import type { Page } from './slots';

/** What a page has beside it: a column of its own at the right, or a part of the page itself. */
export type Aside = 'column' | 'beside' | 'under';
/** One line in the list of settings. The pages in it stand behind tabs, so the list stays short. */
export type Room = { id: string; name: string; group: string; pages: string[] };

const room = (group: string, id: string, name: string, ...pages: string[]): Room => ({ id, name, group, pages });
/** Every line of the list, in its order. A page that is in none of them comes last. */
export const ROOMS: Room[] = [
  room('', 'start', 'Getting started', 'page:start/start'),
  room('Reviews', 'repos', 'Repositories', 'page:allowed/repositories', 'page:places/folders'),
  room('Reviews', 'sync', 'Sync and alerts', 'page:settings/sync'),
  room('Reviews', 'risk', 'Risk', 'page:settings/risk'),
  room('Reviews', 'comments', 'Comments', 'page:settings/comments'),
  room('Reviews', 'you', 'You as a reviewer', 'page:judgement/judge', 'page:own/given', 'page:puzzle/find'),
  room('Sift', 'connect', 'Connections', 'page:doors/services', 'page:doors/work'),
  room('Sift', 'look', 'Appearance', 'page:settings/appearance'),
  room('Sift', 'keys', 'Keyboard', 'page:keyboard/keys'),
  room('Sift', 'links', 'Links', 'page:links/page'),
  room('Sift', 'terminal', 'Terminal', 'page:terminal/terminal'),
  room('Add-ons', 'market', 'Marketplace', 'page:market/market'),
  room('Add-ons', 'plugins', 'Plugins', 'page:plugins/plugins'),
  room('Add-ons', 'pet', 'Pet', 'page:pet/pet'),
  room('About', 'news', "What's new", 'page:news/news'),
  room('About', 'app', 'Updates and beta', 'page:update/updates', 'page:betas/all'),
  room('About', 'book', 'Design system', 'page:book/design'),
  room('About', 'report', 'Report a problem', 'page:report/report'),
];
/** Those that need the room, or whose right side is chosen on the left. All others are one centred page. */
const ASIDES: Record<string, Aside> = {
  'page:market/market': 'column',
  'page:plugins/plugins': 'column',
  'page:news/news': 'column',
  'page:pet/pet': 'column',
  'page:puzzle/find': 'column',
  'page:judgement/judge': 'under',
  'page:links/page': 'under',
};
export const asideOf = (id: string): Aside => ASIDES[id] ?? 'beside';

/** The lines to show, each with the pages that are there now. */
export function roomsOf(pages: Page[]): (Omit<Room, 'pages'> & { pages: Page[] })[] {
  const known = new Set(ROOMS.flatMap((r) => r.pages));
  const rest = pages.filter((p) => !known.has(p.id)).map((p) => room('More', p.id, p.name, p.id));
  return [...ROOMS, ...rest]
    .map((r) => ({ ...r, pages: r.pages.flatMap((id) => pages.find((p) => p.id === id) ?? []) }))
    .filter((r) => r.pages.length);
}
export const roomAt = (pages: Page[], id: string | null) =>
  roomsOf(pages).find((r) => r.pages.some((p) => p.id === id));
/** What ↑ and ↓ go through: the lines, where you are in the one that is open. */
export const walkOf = (pages: Page[], id: string | null) =>
  roomsOf(pages).map((r) => r.pages.find((p) => p.id === id)?.id ?? r.pages[0]!.id);

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
export type Found = { page: Page; setting: string; room: string };
/** What the box above the list finds: settings and pages by name, or by another word for them. */
export function findSettings(pages: Page[], typed: string): Found[] {
  const words = wordsOf(typed);
  if (!words.length) return [];
  const first = typed.trim().toLowerCase();
  return roomsOf(pages)
    .flatMap((r) =>
      r.pages.flatMap((page) => [
        { page, setting: '', room: r.name, name: page.name, also: `${r.name} ${page.about ?? ''}` },
        ...(page.finds ?? [])
          .filter(([name]) => name !== page.name)
          .map(([name, also = '']) => ({ page, setting: name, room: r.name, name, also: `${also} ${page.name}` })),
      ]),
    )
    .map((x) => {
      const name = x.name.toLowerCase();
      const all = `${name} ${x.also.toLowerCase()}`;
      const fits = words.every((w) => wordsOf(all).some((has) => has.startsWith(w)));
      const rank = name.startsWith(first) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2;
      return { ...x, rank: fits ? rank : 9 };
    })
    .filter((x) => x.rank < 9)
    .sort((a, b) => a.rank - b.rank);
}
