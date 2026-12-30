import type { ReactNode } from 'react';

/** Bars for lines of text, each as wide as this many percent. No two of them are the same. */
const bars = (kind: string, ...wide: number[]) =>
  wide.map((w) => <i key={w} className={kind} style={{ width: `${w}%` }} />);

/** What stands in a column of a sketch. */
export const List = () => <div>{bars('words', 80, 60, 90, 50, 70)}</div>;
export const Summary = () => (
  <div>
    {bars('title', 60)}
    {bars('words', 95, 70)}
  </div>
);
export const Question = () => (
  <div className="ask">
    {bars('title', 75)}
    {bars('words', 90)}
    <i className="press" />
  </div>
);
export const Code = ({ short }: { short?: boolean }) => (
  <div className="code">
    {bars('words', 55, 70)}
    {bars('added', 80, 65)}
    {!short && bars('words', 40, 75, 60)}
  </div>
);
/** Lines that wait closed. */
export const Shut = () => <div className="shut">{bars('words', 35)}</div>;

/** The parts of Sift as boxes, only to show what stands where. `cols` is how wide each column is. A screen reader passes over it. */
export const Sketch = ({ cols, dark, children }: { cols: string; dark?: boolean; children: ReactNode }) => (
  <div className={`sketch${dark ? ' dark' : ''}`} aria-hidden="true" style={{ gridTemplateColumns: cols }}>
    {children}
  </div>
);
