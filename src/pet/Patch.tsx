import type { Outside } from './outside';
import './patch.css';

const FLAT = 'M2 57.5A38 5 0 1 0 78 57.5A38 5 0 1 0 2 57.5Z';
const STAR = 'l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z';
/** The weather a pet on the desktop stands in: a still drawing at its feet, as wide as the pet. It has an edge, because what lies under it can be light or dark. */
export function Patch({ sky: { weather, night, along } }: { sky: Outside }) {
  /** The shadow points away from the sun, and is long when that is low. */
  const off = (0.5 - along) * 2;
  const long = Math.abs(off);
  return (
    <svg className="patch" aria-hidden="true" viewBox="0 0 80 63">
      {weather === 'clear' && !night && (
        <>
          <path d={FLAT} fill="#ffd75e" stroke="#b57c12" />
          <ellipse cx={40 + off * 16} cy="58.5" rx={13 + long * 8} ry="2.6" fill="#8a5a10" />
        </>
      )}
      {weather === 'clear' && night && (
        <>
          <path d={FLAT} fill="#34406b" stroke="#aab4de" />
          <path d={`M8 52.5${STAR}M72 53.5${STAR}M24 55.5${STAR}`} fill="#f4ecd0" stroke="#34406b" strokeWidth=".5" />
        </>
      )}
      {weather === 'cloudy' &&
        [
          ['#5d6976', 5],
          ['#c3ccd5', 3],
        ].map(([colour, width]) => (
          <path
            key={colour}
            d="M12 50.5h22M42 50.5h26M4 55.5h34M47 55.5h28M10 60h18M37 60h32"
            fill="none"
            stroke={`${colour}`}
            strokeWidth={width}
            strokeLinecap="round"
          />
        ))}
      {weather === 'rain' && (
        <>
          <path d={FLAT} fill={night ? '#2f5478' : '#6ba6d0'} stroke={night ? '#9cc6e2' : '#2f6385'} />
          <g fill="none" stroke="#fff">
            <ellipse cx="13" cy="57.5" rx="6" ry="2" />
            {!night && <ellipse cx="68" cy="58" rx="5" ry="1.7" />}
          </g>
          {night && <path d="M66 54.5a3.5 3 0 1 0 5 4.5 4 3.5 0 0 1-5-4.5z" fill="#f4ecd0" />}
        </>
      )}
      {weather === 'snow' && (
        <>
          <path
            d="M1 62.5C3 53 14 49 22 54.5C32 59 50 59 58 53.5C66 48 77 53 79 62.5Z"
            fill={night ? '#c3cfe6' : '#fff'}
            stroke="#6f8297"
          />
          {night && <path d={`M10 53${STAR}M70 52${STAR}`} fill="#34406b" />}
        </>
      )}
    </svg>
  );
}

/** Milliseconds that it falls. */
export const SHOWER = 3000;
const FALLS = Array.from({ length: 34 }, (_, i) => [((i * 73.7) % 114) + 3, (i * 0.618 * 200) % 200] as const);
const SPARKS = FALLS.filter(([, y]) => y % 3 < 1);
/** What falls for a moment after you shook the pet. Clouds alone let nothing fall. */
export function Shower({ sky: { weather, night } }: { sky: Outside }) {
  if (weather === 'cloudy') return null;
  const rain = FALLS.map(([x, y]) => `M${x} ${y}v8`).join('');
  return (
    <span className="shower">
      <svg aria-hidden="true" viewBox="0 0 120 200" style={{ animationDuration: `${SHOWER}ms` }}>
        {weather === 'rain' && (
          <g strokeLinecap="round">
            <path d={rain} stroke="#fff" strokeWidth="3" />
            <path d={rain} stroke="#3f83b5" strokeWidth="1.6" />
          </g>
        )}
        {weather === 'snow' && (
          <g fill="#fff" stroke="#6f8297" strokeWidth=".6">
            {FALLS.map(([x, y]) => (
              <circle key={y} cx={x} cy={y} r="2" />
            ))}
          </g>
        )}
        {weather === 'clear' && (
          <path
            d={SPARKS.map(([x, y]) => `M${x} ${y}${STAR}`).join('')}
            fill={night ? '#f4ecd0' : '#ffc93d'}
            stroke="#6b5714"
            strokeWidth=".5"
          />
        )}
      </svg>
    </span>
  );
}
