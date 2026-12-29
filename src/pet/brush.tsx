import { createContext, type ReactNode, use, useId } from 'react';
import type { Style } from './design';

export const INK = '#2b2230';
const PAPER = '#fffaf0';
const HEAD = 'M50 7C71 7 84 18 84 34C84 48 71 55 50 55C29 55 16 48 16 34C16 18 29 7 50 7Z';
const LIT = 'M52 8.2C71 8.2 82.8 19 82.8 33C82.8 45 71 51 53 51C33 51 20 44 20 31C20 17.6 32 8.2 52 8.2Z';

/** The styles that draw the same shapes, each with a brush of its own. */
export type Brushed = Extract<Style, 'new' | 'ink' | 'clay'>;
const Brush = createContext<{ style: Brushed; light: string }>({ style: 'new', light: '' });
/** All shapes in here are drawn in this style. */
export function Brushes({ style, children }: { style: Brushed; children: ReactNode }) {
  // Another pet on the same page has its own light, because that is mixed from its own colour.
  const light = `light${useId().replace(/\W/g, '')}`;
  return <Brush value={{ style, light }}>{children}</Brush>;
}

/** The light on clay: from the upper left, over the rounding, into the shade. It has to stand in a part that always shows. */
export function Light() {
  const { style, light } = use(Brush);
  if (style !== 'clay') return null;
  return (
    <defs>
      <radialGradient id={light} cx=".36" cy=".24" r=".88">
        <stop offset="0" stopColor="#fff" stopOpacity=".55" />
        <stop offset=".42" stopColor="#fff" stopOpacity="0" />
        <stop offset=".68" stopColor="var(--dark)" stopOpacity=".12" />
        <stop offset="1" stopColor="var(--dark)" stopOpacity=".85" />
      </radialGradient>
    </defs>
  );
}

type Geometry =
  | { as: 'path'; d: string }
  | { as: 'circle'; cx: number; cy: number; r: number }
  | { as: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { as: 'rect'; x: number; y: number; width: number; height: number; rx: number };
type ShapeProps = Geometry & {
  fill?: string;
  transform?: string;
  /** Lies on another shape, as a patch does, and so has no edge. With `new` only that style leaves it out. */
  flat?: boolean | 'new';
};
/** One shape of a pet. The colour of the pet, unless it says otherwise. */
export function Shape({ as: As, flat: lies = false, fill = 'var(--pet)', transform, ...at }: ShapeProps) {
  const { style, light } = use(Brush);
  const flat = lies === 'new' ? style === 'new' : lies;
  // The union of all of them is more than TypeScript follows through a name that stands for four.
  const Any = As as 'path';
  const shape = at as { d: string };
  if (style === 'ink')
    return (
      <g transform={transform}>
        {!flat && <Any {...shape} fill={PAPER} />}
        {/* The colour is a little beside the line, as in a print, but never past it. */}
        <Any {...shape} fill={fill} transform="translate(.6 .5)" />
        {!flat && (
          <g fill="none" stroke={INK}>
            <Any {...shape} strokeWidth="2.3" />
            <Any {...shape} strokeWidth=".9" transform="translate(.7 .4) rotate(-.9 48 40)" />
          </g>
        )}
      </g>
    );
  if (style === 'clay')
    return (
      <g transform={transform}>
        <Any {...shape} fill={fill} />
        <Any {...shape} fill={`url(#${light})`} opacity={flat ? 0.35 : 1} />
      </g>
    );
  // Every pet shows on every wallpaper, also a pale one on a pale ground.
  const edge = flat ? {} : { stroke: 'var(--shade)', strokeWidth: 2 };
  return <Any {...shape} transform={transform} fill={fill} {...edge} />;
}

/** The big shape of the head. The flat one has its shade as a second shape below it. */
export function Head() {
  if (use(Brush).style !== 'new') return <Shape as="path" d={HEAD} />;
  return (
    <>
      <path d={HEAD} fill="var(--shade)" />
      <path d={LIT} />
    </>
  );
}
/** The shade of the head on the body, which a pen leaves out. */
export const Under = () =>
  use(Brush).style === 'ink' ? null : <ellipse cx="51" cy="53" rx="17" ry="4.5" fill="var(--shade)" />;

/** A tail as one thick line. */
export function Rope({ d, width }: { d: string; width: number }) {
  const { style } = use(Brush);
  if (style === 'ink')
    return (
      <g fill="none">
        <path d={d} stroke={INK} strokeWidth={width + 3.2} />
        <path d={d} stroke={PAPER} strokeWidth={width - 1} />
        <path d={d} stroke="var(--pet)" strokeWidth={width - 2.4} transform="translate(.7 .7)" />
      </g>
    );
  if (style === 'clay')
    return (
      <g fill="none">
        <path d={d} stroke="var(--dark)" strokeWidth={width + 2.4} />
        <path d={d} stroke="var(--pet)" strokeWidth={width} transform="translate(-.4 -.6)" />
        <path d={d} stroke="#fff" strokeOpacity=".3" strokeWidth={width * 0.34} transform="translate(-1.3 -1.7)" />
      </g>
    );
  return (
    <g fill="none">
      <path d={d} stroke="var(--shade)" strokeWidth={width + 2} />
      <path d={d} stroke="var(--pet)" strokeWidth={width} />
    </g>
  );
}

/** Round spots, or a few strokes of a pen. */
export function Cheeks({ fill }: { fill: string }) {
  if (use(Brush).style === 'ink')
    return (
      <path
        fill="none"
        stroke="#e8574a"
        strokeWidth="1.5"
        d="M25.4 43.6l1.8-3.6M28.6 44l1.8-3.6M31.8 43.6l1.6-3.2M73 43.2l1.6-3.4M76 43.4l1.6-3.4M79 42.8l1.4-3"
      />
    );
  return (
    <>
      <ellipse cx="28.5" cy="42" rx="5.4" ry="3.5" fill={fill} />
      <ellipse cx="76" cy="41.5" rx="4.4" ry="3.2" fill={fill} />
    </>
  );
}

/** The cells of a drawing, as one path for each colour. `all` is the outline of them together. */
export function Drawing({ all, children }: { all: string; children: ReactNode }) {
  const { style, light } = use(Brush);
  if (style === 'ink')
    return (
      <>
        <path d={all} fill={PAPER} stroke={INK} strokeWidth="4.4" />
        <g transform="translate(.9 .8)">{children}</g>
      </>
    );
  if (style === 'clay')
    return (
      <>
        <Light />
        {children}
        <path d={all} fill={`url(#${light})`} opacity=".45" />
      </>
    );
  return children;
}
