/** What the scenes of the release notes share: how to open Sift, go somewhere and cut a part out. */
import type { Page } from '@playwright/test';
import type { World } from '../../e2e/world';
import type { Piece, Theme } from './art';

export type Clip = { x: number; y: number; width: number; height: number };
export type Kept = Record<string, unknown>;
export type Way = {
  change?: (w: World) => void;
  kept?: Kept;
  url?: string;
  width?: number;
  height?: number;
  before?: (page: Page) => Promise<void>;
};
export type Tools = { theme: Theme; open(way?: Way): Promise<Page> };

export type Scenes = Record<string, (t: Tools) => Promise<Piece[]>>;

export const RETRY = 'Retry failed orders';
export const row = (page: Page, title = RETRY) => page.locator('#rows .row', { hasText: title }).click();
export const rest = (page: Page) => page.clock.runFor(2_000);
export async function settings(page: Page, name: string) {
  await page.keyboard.press('Meta+,');
  const at = page.locator('#rows').getByRole('button', { name, exact: true });
  await rest(page);
  await at.click();
}
export async function find(page: Page, what: string) {
  await page.keyboard.press('Meta+k');
  await page.locator('#pal input').fill(what);
}
/** A part of the page as it is, with its place in the picture. */
export async function cut(
  page: Page,
  clip: Clip,
  at: Omit<Piece, 'src' | 'width'>,
  width = clip.width,
): Promise<Piece> {
  await rest(page);
  await page.mouse.move(0, 0);
  const src = `data:image/png;base64,${(await page.screenshot({ clip })).toString('base64')}`;
  return { src, width, ...at };
}
/** The box around something, with room on each side. */
export async function around(page: Page, what: string, room = 0): Promise<Clip> {
  await rest(page);
  const b = (await page.locator(what).first().boundingBox())!;
  return { x: b.x - room, y: b.y - room, width: b.width + 2 * room, height: b.height + 2 * room };
}
