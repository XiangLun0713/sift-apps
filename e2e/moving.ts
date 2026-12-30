import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { goods } from './goods';

const from = (folder: string, file: string) => new URL(`../marketplace/moving/${folder}/${file}`, import.meta.url);
const text = (folder: string, file: string) => readFileSync(from(folder, file), 'utf8');
/** A real one of the marketplace, as GitHub gives it. */
export const movingItem = (folder: string): ReturnType<typeof goods>[number] => ({
  kind: 'moving',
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
export const idOfMoving = (folder: string) =>
  `moving-00000000-0000-4000-8000-${Buffer.from(folder.padEnd(6)).toString('hex').slice(0, 12)}`;
/** Has these added already, as after an earlier day, and the first one on. Before the app opens. */
export async function hasMoving(page: Page, folders: string[], moves = 'answers', on = true) {
  const all = folders.map((folder) => {
    const theme = text(folder, 'theme.json');
    const webp = picture(folder);
    const { name } = JSON.parse(theme) as { name: string };
    const kept = { id: idOfMoving(folder), name, text: theme };
    return { kept, picture: webp && `data:image/webp;base64,${webp}` };
  });
  await page.addInitScript(
    ([themes, chosen, how]) => {
      if (localStorage.getItem('sift.world') === null) localStorage.setItem('sift.world', JSON.stringify(chosen));
      localStorage.setItem('sift.worldMoves', JSON.stringify(how));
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
    },
    [all, on ? all[0]!.kept.id : 'off', moves] as const,
  );
}
