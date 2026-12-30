import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { goods } from './goods';

const from = (folder: string, file: string) => new URL(`../marketplace/themes/${folder}/${file}`, import.meta.url);
export const textOf = (folder: string) => text(folder, 'theme.json');
const text = (folder: string, file: string) => readFileSync(from(folder, file), 'utf8');
/** A real one of the marketplace, as GitHub gives it. */
export const movingItem = (folder: string): ReturnType<typeof goods>[number] => ({
  kind: 'themes',
  folder,
  files: {
    ...Object.fromEntries(['item.json', 'about.md', 'icon.svg', 'theme.json'].map((f) => [f, text(folder, f)])),
    ...(picture(folder) && { 'picture.webp': '' }),
  },
});
/** Its picture as base64, or an empty text for one without. */
export function picture(folder: string) {
  try {
    return readFileSync(from(folder, 'picture.webp')).toString('base64');
  } catch {
    return '';
  }
}
const pairOf = (folder: string) =>
  `00000000-0000-4000-8000-${Buffer.from(folder.padEnd(6)).toString('hex').slice(0, 12)}`;
export const idOfMoving = (folder: string) => `moving-${pairOf(folder)}`;
/** The one of these for that hour, as it stands with your looks. */
export const lookOf = (folder: string, hour: 'light' | 'dark') =>
  `own-${pairOf(folder).replace('00000000', hour === 'light' ? '11111111' : '22222222')}`;
/** What makes these move, where Sift keeps it. Before the app opens. */
async function keepMoving(page: Page, folders: string[]) {
  const all = folders.map((folder) => {
    const theme = text(folder, 'theme.json');
    const webp = picture(folder);
    const { name } = JSON.parse(theme) as { name: string };
    const kept = { id: idOfMoving(folder), name, text: theme };
    return { kept, picture: webp && `data:image/webp;base64,${webp}` };
  });
  await page.addInitScript((themes) => {
    // Sift asks for the same place after this, and waits its turn.
    const r = indexedDB.open('sift-moving', 1);
    r.onupgradeneeded = () => {
      const [a, b] = ['themes', 'pictures'].map((s) => r.result.createObjectStore(s));
      for (const t of themes) {
        a!.put(t.kept, t.kept.id);
        if (t.picture) b!.put(t.picture, t.kept.id);
      }
    };
    r.onsuccess = () => r.result.close();
  }, all);
}
/** Puts these where Sift keeps its settings, once. */
export const settings = (page: Page, all: Record<string, unknown>) =>
  page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values))
      if (localStorage.getItem(`sift.${key}`) === null) localStorage.setItem(`sift.${key}`, JSON.stringify(value));
  }, all);
/** Has these added already, as after an earlier day. The first one is your look, and `on` says whether it may move. */
export async function hasMoving(page: Page, folders: string[], moves = 'answers', on = true) {
  await keepMoving(page, folders);
  const own = folders.flatMap((folder) => {
    const { name, looks } = JSON.parse(text(folder, 'theme.json')) as { name: string; looks: Record<string, object> };
    return Object.entries(looks).map(([hour, look]) => ({
      ...{ ...look, name, id: lookOf(folder, hour as 'light'), pair: pairOf(folder) },
    }));
  });
  const [first] = folders as [string];
  await settings(page, {
    looks: { own, light: lookOf(first, 'light'), dark: lookOf(first, 'dark') },
    world: on ? [idOfMoving(first)] : [],
    worldMoves: moves,
  });
}
/** The same as Sift 1.3 left it: in a list of their own, and one of them, or none, over your look. */
export async function hadMoving(page: Page, folders: string[], worn = 'off') {
  await keepMoving(page, folders);
  await settings(page, { world: worn });
}
