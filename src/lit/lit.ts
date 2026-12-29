import type { KeyId } from '../keys';

/** The only keys that light, with the first that helps in front. They move and read. What decides about a PR is never here. */
export const LIGHTS = ['go', 'nextPlace', 'scroll'] as const satisfies KeyId[];
export type Light = (typeof LIGHTS)[number];
/** How often you used each by yourself. */
export type Used = Partial<Record<Light, number>>;

/** After this many times without the light, you know it for good. */
export const KNOWN = 3;
/** How long nothing happens before a key lights, in milliseconds. Each time you did it yourself makes it longer. */
const PAUSE = 4_000;
export const pauseFor = (used: Used, id: Light) => PAUSE * (1 + (used[id] ?? 0));
export const isKnown = (used: Used, id: Light) => (used[id] ?? 0) >= KNOWN;

/** One use. With the light on it was the light that said so, and that teaches nothing yet. */
export const countUse = (used: Used, id: Light, lit: boolean): Used =>
  lit || isKnown(used, id) ? used : { ...used, [id]: (used[id] ?? 0) + 1 };

/** Someone who had Sift before knows the keys that they pressed then. */
export const usedBefore = (tried: string[]): Used =>
  Object.fromEntries(LIGHTS.filter((id) => tried.includes(id)).map((id) => [id, KNOWN]));

type Now = {
  /** Something else has the keys: a sheet, focus mode, or an approval that is held. */
  busy: boolean;
  /** Home names a PR to start with. */
  home: boolean;
  /** You are in a PR that you review. */
  reads: boolean;
  /** Nothing is left but to decide, and that is yours alone. */
  decides: boolean;
};
/** What could light now, the best first. Which of them is on the screen is only known once it lights. */
export function couldLight({ busy, home, reads, decides }: Now, used: Used): Light[] {
  if (busy) return [];
  const all: Light[] = home ? ['go'] : reads ? (decides ? ['scroll'] : ['nextPlace', 'scroll']) : [];
  return all.filter((id) => !isKnown(used, id));
}
