import { expect, test } from 'bun:test';
import { busy, PARTS, table } from './theme-cost';

test('the table says what the theme adds to the same work without it', () => {
  const round = PARTS.map((_, i) => ({ sift: i * 2, screen: 1, graphics: i ? 5 : null }));
  const lines = table([round, round]).split('\n');
  expect(lines).toHaveLength(PARTS.length + 2);
  expect(lines[2]).toBe('| off, at rest | 0.0 |  | 1.0 |  | not known |  |');
  expect(lines[7]).toBe('| when you act, going through the queue | 10.0 | 2.0 | 1.0 | 0.0 | 5.0 | 0.0 |');
});
test('the busiest chip counts, and a Mac that does not say gives nothing', () => {
  expect(busy('{"Device Utilization %"=3,"a"=1} {"Device Utilization %"=41}')).toBe(41);
  expect(busy('')).toBeNull();
});
