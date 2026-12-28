import { read, write } from '../tokens/contrast';

/** A colour as the eye sees it (OKLab): how light it is from 0 to 1, then how green or red, and how blue or yellow. */
export type Lab = [l: number, a: number, b: number];

const straight = (n: number) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
const curved = (n: number) => (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055);

export function toLab(hex: string): Lab {
  const [r, g, b] = read(hex).map((n) => straight(n / 255)) as Lab;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function toRgb([light, a, b]: Lab): number[] {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const fits = (rgb: number[]) => rgb.every((n) => n > -0.0005 && n < 1.0005);

/** The nearest colour that a screen can show: as light and of the same hue, with less colour in it where it must be. */
export function toHex([l, a, b]: Lab): string {
  const light = Math.max(0, Math.min(1, l));
  let [none, all] = [0, 1];
  if (!fits(toRgb([light, a, b])))
    for (let i = 0; i < 16; i++) {
      const half = (none + all) / 2;
      if (fits(toRgb([light, a * half, b * half]))) none = half;
      else all = half;
    }
  else none = 1;
  const rgb = toRgb([light, a * none, b * none]);
  return write(rgb.map((n) => curved(Math.max(0, Math.min(1, n))) * 255));
}

/** How much colour is in it, and which, in degrees. */
export const chroma = ([, a, b]: Lab) => Math.hypot(a, b);
export const hue = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
export const ofHue = (l: number, c: number, h: number): Lab => [
  l,
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];
/** How far apart two colours look. About 0.02 is the least that anyone sees. */
export const apart = (x: string, y: string) => {
  const [p, q] = [toLab(x), toLab(y)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
