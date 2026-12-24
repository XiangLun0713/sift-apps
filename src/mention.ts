export type Person = { login: string; name: string };

/** The unfinished @name just before the cursor. */
export function mentionAt(text: string, caret: number): { from: number; query: string } | null {
  const m = /(?:^|[\s([{,;:>*_~])@([\w-]*(?:\/[\w-]*)?)$/.exec(text.slice(0, caret));
  return m ? { from: caret - m[1]!.length, query: m[1]! } : null;
}

const MOST = 6;
/** People on this PR first, then those whose login or name starts with what was typed. */
export function suggest(people: Person[], query: string, near: string[]): Person[] {
  const q = query.toLowerCase();
  const rank = (p: Person) => {
    const login = p.login.toLowerCase();
    const words = p.name.toLowerCase().split(/\s+/);
    const team = login.includes('/');
    if (!q) return near.includes(p.login) ? 0 : -1;
    const at =
      login.startsWith(q) || (team && login.split('/')[1]!.startsWith(q))
        ? 1
        : words.some((w) => w.startsWith(q))
          ? 2
          : login.includes(q) || p.name.toLowerCase().includes(q)
            ? 3
            : -1;
    return at < 0 ? -1 : at + (near.includes(p.login) ? 0 : 3) + (team ? 0.5 : 0);
  };
  return people
    .map((p) => [rank(p), p] as const)
    .filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0] || a[1].login.localeCompare(b[1].login))
    .slice(0, MOST)
    .map(([, p]) => p);
}

export type Image = { name: string; data: string };
const TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};
export const ACCEPT = Object.keys(TYPES).join(',');
export const extension = (type: string): string | undefined => TYPES[type];
/** Only pictures that the text still shows are sent. */
export const used = (text: string, images: Image[]) => images.filter((i) => text.includes(`](./${i.name})`));
export function freeName(ext: string, images: Image[]): string {
  let n = images.length + 1;
  while (images.some((i) => i.name.startsWith(`image-${n}.`))) n++;
  return `image-${n}.${ext}`;
}
