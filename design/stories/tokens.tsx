import type { CSSProperties, ReactNode } from 'react';
import { closer, COLOURS, CORNERS, FONTS, type Named, SIZES, SPACES, TIMES, weakest } from '../names';
import type { Part } from '../story';

const Table = ({ all, show }: { all: Named[]; show(t: Named): ReactNode }) => (
  <table className="tokens">
    <thead>
      <tr>
        <th>Name</th>
        <th>Value</th>
        <th>Shown</th>
        <th>Use</th>
      </tr>
    </thead>
    <tbody>
      {all.map((t) => (
        <tr key={t.name}>
          <td>
            <code>{t.name}</code>
          </td>
          <td>
            {t.light}
            {closer(t.name) && `, ${closer(t.name)} in compact`}
          </td>
          <td>{show(t)}</td>
          <td>{t.use}</td>
        </tr>
      ))}
    </tbody>
  </table>
);
const Swatch = ({ name, theme }: { name: string; theme: 'light' | 'dark' }) => {
  const least = weakest(name, theme);
  return (
    <span className="pair" style={{ colorScheme: theme }}>
      <i className="swatch" style={{ background: `var(${name})` }} />
      {least && <span title="The weakest contrast on the four plain grounds">{least.toFixed(1)} : 1</span>}
    </span>
  );
};
const Colours = () => (
  <table className="tokens">
    <thead>
      <tr>
        <th>Name</th>
        <th>Light</th>
        <th>Dark</th>
        <th>Use</th>
      </tr>
    </thead>
    <tbody>
      {COLOURS.map((c) => (
        <tr key={c.name}>
          <td>
            <code>{c.name}</code>
          </td>
          <td>
            <Swatch name={c.name} theme="light" />
            {c.light}
          </td>
          <td>
            <Swatch name={c.name} theme="dark" />
            {c.dark}
          </td>
          <td>{c.use}</td>
        </tr>
      ))}
    </tbody>
  </table>
);
const styled = (style: CSSProperties, says?: string) => <span style={style}>{says ?? 'Refuse old refunds'}</span>;

const all = (show: () => ReactNode) => [{ id: 'all', name: 'All of them', show }];
export const TOKENS: Part[] = [
  {
    id: 'colour',
    name: 'Colour',
    group: 'Tokens',
    use: 'Colour means risk or status. Text needs a contrast of 4.5 to 1 on every ground it stands on. The number is the weakest on the four plain grounds.',
    not: 'For decoration, or as the only sign of something. A row painted with --sel, --addn or --deln also sets --dim to --mid.',
    stories: all(() => <Colours />),
  },
  {
    id: 'space',
    name: 'Space',
    group: 'Tokens',
    use: 'For every gap, margin and padding. The grid is 4, and 8 is the usual step.',
    not: '2 outside a small part. It is for the inside of a key and its like.',
    stories: all(() => (
      <Table all={SPACES} show={(t) => <i className="length" style={{ width: `var(${t.name})` }} />} />
    )),
  },
  {
    id: 'corner',
    name: 'Corners',
    group: 'Tokens',
    use: 'Small for a key, medium for a button or a row, large for a pop-up.',
    not: 'For a panel. Its corners are square.',
    stories: all(() => (
      <Table all={CORNERS} show={(t) => <i className="corner" style={{ borderRadius: `var(${t.name})` }} />} />
    )),
  },
  {
    id: 'text',
    name: 'Text sizes',
    group: 'Tokens',
    use: 'All sizes are in rem, so they follow the text size that the user picked.',
    not: 'A size in pixels, or a new one between two of these.',
    stories: all(() => <Table all={SIZES} show={(t) => styled({ fontSize: `var(${t.name})` })} />),
  },
  {
    id: 'font',
    name: 'Fonts',
    group: 'Tokens',
    use: 'Sans for Sift, mono for code. Serif means that Claude wrote it.',
    not: 'Serif for words by Sift or by a person.',
    stories: all(() => <Table all={FONTS} show={(t) => styled({ fontFamily: `var(${t.name})` })} />),
  },
  {
    id: 'time',
    name: 'Times',
    group: 'Tokens',
    use: 'For a change of state. Point at a row to see its time.',
    not: 'To tell the user something. With less motion turned on in macOS, all of it is off.',
    stories: all(() => (
      <Table all={TIMES} show={(t) => <i className="time" style={{ transition: `transform var(${t.name})` }} />} />
    )),
  },
];
