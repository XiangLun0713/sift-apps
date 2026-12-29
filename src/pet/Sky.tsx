import { type CSSProperties, type ReactNode, useEffect, useId, useState } from 'react';
import { lightAt } from './sun';
import { weatherAt } from './weather';
import './sky.css';

/** Milliseconds from one weather to the next. */
export const CHANGE = 20_000;
/** They mean nothing about risk, like the colours of the pet. */
const COLOURS = {
  '--sun': 'light-dark(#ffc93d, #f3c04a)',
  '--sun-low': 'light-dark(#ff9d4d, #f39a56)',
  '--moon': 'light-dark(#c9b980, #f4ecd0)',
  '--drop': 'light-dark(#5b95bd, #9cc6e2)',
  '--flake': 'light-dark(#aebccb, #e8eef5)',
};
const own = (all: Record<string, string | number>) => all as CSSProperties;

/** Drawn over and over, side by side and below each other. Falling by this height, it looks the same again. */
const TALL = 88;
/** How wide a drawing is, the seconds it falls, and what is in it: a drop at `x y`, or a flake at `x y size`. */
type Sheet = [width: number, seconds: number, at: string];
/** Rain and snow are five sheets each, so that they can get thinner one sheet at a time. */
const RAIN: Sheet[] = [
  [83, 0.56, '8 6, 47 52'],
  [71, 0.6, '22 28, 60 70'],
  [97, 0.53, '35 14, 80 60'],
  [89, 0.58, '14 44, 66 4'],
  [79, 0.55, '52 24, 30 74'],
];
const SNOW: Sheet[] = [
  [88, 7.5, '10 12 1.8, 52 58 1.5'],
  [74, 9, '30 34 2, 62 74 1.3'],
  [96, 8, '70 18 1.6, 24 64 1.9'],
  [81, 11, '44 8 1.2, 12 48 1.1, 66 40 1.2'],
  [67, 10, '20 24 1.2, 50 80 1.4'],
];
const spots = (at: string) => at.split(', ').map((spot) => spot.split(' '));
function Falls({ name, sheets }: { name: 'rain' | 'snow'; sheets: Sheet[] }) {
  const id = useId();
  return (
    <span className={name}>
      {sheets.map(([width, seconds, at], i) => (
        <span key={width} style={own({ '--nth': i, '--falls': `${seconds}s` })}>
          <svg aria-hidden="true">
            <pattern id={`${id}${name}${i}`} width={width} height={TALL} patternUnits="userSpaceOnUse">
              {spots(at).map(([x, y, size]) =>
                size ? <circle key={x} cx={x} cy={y} r={size} /> : <path key={x} d={`M${x} ${y}v8`} />,
              )}
            </pattern>
            <rect width="100%" height="100%" fill={`url(#${id}${name}${i})`} />
          </svg>
        </span>
      ))}
    </span>
  );
}

const STARS = '8 30, 17 12, 29 44, 41 16, 55 34, 66 10, 79 40, 91 18';
const CLOUDS = [
  { left: '43%', top: '4%', scale: 0.75 },
  { left: '7%', top: '9%', scale: 0.95 },
  { left: '70%', top: '15%', scale: 1.05 },
];
const Sun = () => (
  <svg className="orb sun" aria-hidden="true" viewBox="-15 -15 30 30">
    <circle r="7.5" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
      <path key={turn} d="M10.5 0H13" transform={`rotate(${turn})`} />
    ))}
  </svg>
);
const Moon = () => (
  <svg className="orb moon" aria-hidden="true" viewBox="-15 -15 30 30">
    <path d="M3-9A9 9 0 1 0 9 5A7.5 7.5 0 0 1 3-9Z" />
  </svg>
);

/** The sun or the moon and some weather around the pet, which stays the same one when this goes on or off. */
export function Sky({ on, now, children }: { on: boolean; now: number; children: ReactNode }) {
  const at = new Date(now);
  const weather = weatherAt(at);
  const { night, along, low } = lightAt(at);
  /** The weather before this one, until the change is over. */
  const [was, setWas] = useState(weather);
  useEffect(() => {
    const t = setTimeout(() => setWas(weather), CHANGE);
    return () => clearTimeout(t);
  }, [weather]);
  const turns = was === weather ? undefined : '';
  const change = { ...COLOURS, '--change': `${CHANGE}ms` };
  return (
    <>
      {on && (
        <div
          className="petsky"
          aria-hidden="true"
          data-weather={weather}
          data-was={was}
          data-turns={turns}
          data-light={night ? 'night' : low ? 'low' : 'day'}
          style={own({ ...change, '--along': along, '--high': Math.sin(Math.PI * along) })}
        >
          {night && (
            <span className="starry">
              {spots(STARS).map(([x, y]) => (
                <i key={x} style={{ left: `${x}%`, top: `${y}%` }} />
              ))}
            </span>
          )}
          {night ? <Moon /> : <Sun />}
          <span className="clouds">
            {CLOUDS.map((place, i) => (
              <svg key={place.left} aria-hidden="true" viewBox="0 0 62 26" style={{ ...place, ...own({ '--nth': i }) }}>
                <path d="M12 25a9 9 0 0 1-1-18 14 14 0 0 1 26-1 10 10 0 0 1 13 5 7 7 0 0 1 0 14z" />
              </svg>
            ))}
          </span>
          <Falls name="rain" sheets={RAIN} />
          <Falls name="snow" sheets={SNOW} />
        </div>
      )}
      {children}
      {on && (
        <svg
          className="petground"
          aria-hidden="true"
          viewBox="0 0 300 8"
          preserveAspectRatio="none"
          data-weather={weather}
          data-turns={turns}
          style={own(change)}
        >
          <path className="wet" d="M22 8c4-5 44-5 50 0z" />
          <path className="wet" d="M176 8c6-6 62-6 70 0z" />
          <path className="white" d="M0 8V4C30 1 52 5 84 3S142 5 172 3S236 1 262 4S290 2 300 3V8z" />
        </svg>
      )}
    </>
  );
}
