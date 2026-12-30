/** How a pet can be drawn. The same animal, parts, colours and poses work in each. The second word is what people read. */
export const STYLES = {
  classic: 'Classic',
  new: 'Flat',
  ink: 'Ink',
  pixels: 'Pixels',
  clay: 'Clay',
} as const;
export type Style = keyof typeof STYLES;
export const STYLE_IDS = Object.keys(STYLES) as Style[];
export const isStyle = (raw: unknown): raw is Style => typeof raw === 'string' && Object.hasOwn(STYLES, raw);
/** The style of each pet that has none of its own. An older Sift draws a style it does not know as `classic`. */
export const cleanDesign = (raw: unknown): Style => (isStyle(raw) ? raw : 'classic');
/** By the number of a pet, without any style that this Sift does not know. */
export const cleanStyles = (raw: unknown): Record<number, Style> =>
  Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([, style]) => isStyle(style)));
/** Sift 1.1 knew these two, for all pets together. */
export const isOld = (style: Style | undefined) => style === undefined || style === 'classic' || style === 'new';
