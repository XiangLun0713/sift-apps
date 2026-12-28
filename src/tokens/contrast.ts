/** A colour as a style file writes it: #rgb, #rgba, #rrggbb or #rrggbbaa. */
export type Rgba = [r: number, g: number, b: number, a: number];
export const read = (hex: string): Rgba => {
  const short = hex.length < 6;
  const at = (i: number) => (short ? hex.slice(1 + i, 2 + i).repeat(2) : hex.slice(1 + i * 2, 3 + i * 2));
  const [r, g, b, a] = [0, 1, 2, 3].map((i) => Number.parseInt(at(i) || 'ff', 16));
  return [r!, g!, b!, a! / 255];
};
export const write = (rgb: number[]) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** What you see when a see-through colour lies on a solid one. */
export function over(top: string, ground: string): string {
  const [r, g, b, a] = read(top);
  const [x, y, z] = read(ground);
  return write([r * a + x * (1 - a), g * a + y * (1 - a), b * a + z * (1 - a)]);
}

/** How bright a colour is, from 0 to 1, as WCAG 2.2 counts it. */
export function light(hex: string): number {
  const [r, g, b] = read(hex).map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** From 1, the same, to 21, black on white. WCAG 2.2 AA asks 4.5 for text, and 3 for an edge or a mark. */
export function contrast(text: string, ground: string): number {
  const [a, b] = [light(over(text, ground)), light(ground)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
