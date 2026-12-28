import { type CSSProperties, useEffect, useLayoutEffect, useState } from 'react';
import { api } from '../api';
import type { Name } from '../tokens/own';
import type { Backdrop, Drawing, Look } from './look';
import { usePicture } from './pictures';
import { solve } from './solve';
import { shownNow, useLooks } from './store';

const SIDE = 48;
/** Each drawing is one small tile. `c` is always a checked colour. */
const TILES: Record<Drawing, (c: string) => string> = {
  dots: (c) => `<circle cx="12" cy="12" r="3" fill="${c}"/><circle cx="36" cy="36" r="3" fill="${c}"/>`,
  lines: (c) => `<path d="M-12 12L12 -12M0 48L48 0M36 60L60 36" stroke="${c}" stroke-width="3"/>`,
  waves: (c) => `<path d="M0 16q12 -12 24 0t24 0M0 40q12 -12 24 0t24 0" fill="none" stroke="${c}" stroke-width="3"/>`,
  grid: (c) => `<path d="M0 .75H48M.75 0V48" stroke="${c}" stroke-width="1.5"/>`,
};
/** Where the emoji stand in their tile, how large, and how far they are turned. Always the same. */
const PLACES = [
  [40, 60, 44, -12],
  [170, 40, 30, 10],
  [280, 90, 52, 6],
  [100, 170, 34, 18],
  [220, 200, 46, -8],
  [40, 280, 38, 8],
  [150, 300, 50, -16],
  [290, 310, 32, 14],
] as const;
const FIELD = 340;
const tile = (side: number, inner: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">${inner}</svg>`)}")`;

/** The backdrop as a style: one still picture. */
function styleOf({ gradient, art }: Backdrop, colours: Record<Name, string>, picture: string | null): CSSProperties {
  const layers: string[] = [];
  if (art && 'drawing' in art) layers.push(tile(SIDE, TILES[art.drawing](colours[art.colour])));
  if (art && 'emoji' in art)
    layers.push(
      tile(
        FIELD,
        PLACES.map(
          ([x, y, size, turn], i) =>
            `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${turn} ${x} ${y})">${art.emoji[i % art.emoji.length]}</text>`,
        ).join(''),
      ),
    );
  if (picture) layers.push(`url("${picture}") center / cover no-repeat`);
  if (gradient) layers.push(`linear-gradient(${gradient.angle}deg, ${gradient.colours.join(', ')})`);
  return { background: layers.join(', ') };
}
export const pictureOf = ({ back }: Look) => (back?.art && 'picture' in back.art ? back.art.picture : null);

/** The backdrop of one look, over all of what it stands in. */
export function Behind({ look }: { look: Look }) {
  const picture = usePicture(pictureOf(look));
  if (!look.back) return null;
  return <div className="backing" style={styleOf(look.back, solve(look).colours, picture)} />;
}

const MORE = '(prefers-contrast: more), (prefers-reduced-transparency: reduce)';
/** Whether macOS asks for solid grounds. Yes until it is known, so nothing shines for a moment that should not. */
function useSolid() {
  const [solid, setSolid] = useState(true);
  useEffect(() => {
    const media = matchMedia(MORE);
    const ask = () =>
      void api.wantsSolid().then(
        (wants) => setSolid(wants || media.matches),
        () => setSolid(media.matches),
      );
    ask();
    media.addEventListener('change', ask);
    // You come back from the settings of macOS.
    addEventListener('focus', ask);
    return () => {
      media.removeEventListener('change', ask);
      removeEventListener('focus', ask);
    };
  }, []);
  return solid;
}

/** The one still layer behind the panels. Without a backdrop there is none, and every ground is solid. */
function Layer({ look }: { look: Look }) {
  const off = useSolid();
  useLayoutEffect(() => {
    if (off) return;
    const { dataset } = document.documentElement;
    dataset.backdrop = '';
    return () => {
      delete dataset.backdrop;
    };
  }, [off]);
  return off ? null : (
    <div id="backdrop" aria-hidden="true">
      <Behind look={look} />
    </div>
  );
}
export function BackdropLayer() {
  useLooks();
  const look = shownNow();
  return look.back ? <Layer look={look} /> : null;
}
