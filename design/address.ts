/** Where you are in the book and how it looks, kept behind the # so that a link opens the same. */
export type At = {
  part: string;
  story: string;
  theme: 'light' | 'dark';
  /** One of the looks that come with Sift, which then says light or dark. Empty for Sift's own. */
  look: string;
  /** All spaces, in percent. */
  room: number;
  density: 'comfortable' | 'compact';
  text: number;
  width: number;
};
export const TEXT = { least: 10, most: 18 };
export const ROOM = { least: 75, most: 125 };
export const WIDTH = { least: 240, most: 1600 };
export const FIRST: At = {
  part: '',
  story: '',
  theme: 'dark',
  look: '',
  room: 100,
  density: 'comfortable',
  text: 13,
  width: 720,
};

const within = (raw: string | null, { least, most }: { least: number; most: number }, other: number) => {
  const n = Number(raw);
  return raw && Number.isFinite(n) ? Math.max(least, Math.min(most, n)) : other;
};
export function read(hash: string): At {
  const [place = '', ...rest] = hash.replace(/^#/, '').split('&');
  const [part = '', story = ''] = place.split('/');
  const set = new URLSearchParams(rest.join('&'));
  return {
    part,
    story,
    theme: set.get('theme') === 'light' ? 'light' : 'dark',
    look: /^[a-z-]+$/.exec(set.get('look') ?? '')?.[0] ?? '',
    room: within(set.get('room'), ROOM, FIRST.room),
    density: set.get('density') === 'compact' ? 'compact' : 'comfortable',
    text: within(set.get('text'), TEXT, FIRST.text),
    width: within(set.get('width'), WIDTH, FIRST.width),
  };
}
export function write({ part, story, theme, look, room, density, text, width }: At): string {
  const set = Object.entries({ theme, look, room, density, text, width }).filter(
    ([k, v]) => v !== FIRST[k as keyof At],
  );
  return `#${[story ? `${part}/${story}` : part, ...set.map(([k, v]) => `${k}=${v}`)].join('&')}`;
}
