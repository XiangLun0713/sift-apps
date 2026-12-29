import { expect, test } from 'bun:test';
import { LAID } from '../../e2e/laid';
import { lay } from '../quiet/lay';
import { orderOf } from '../quiet/order';
import { nameIn, onlyGone } from './names';
import { rowAt, rowOf, stripOf, xOf } from './strip';

const files = structuredClone(LAID);
lay(files);

test('each file has a place on the map, one after the other, and a place leads back to its row', () => {
  const strip = stripOf(files, orderOf(files), 600);
  for (const [i, s] of strip.segs.entries()) {
    expect(s.w).toBeGreaterThan(0);
    const next = strip.segs[i + 1];
    if (next) expect(next.x).toBeGreaterThanOrEqual(s.x + s.w);
    else expect(s.x + s.w).toBeLessThanOrEqual(601);
    expect(rowAt(strip, s.x).k).toBe(0);
    const last = s.rows.length - 1;
    expect(rowAt(strip, xOf(s, last) + 0.5)).toEqual({ seg: s, k: last });
  }
});
test('a line that goes is found, also when a new one stands beside it', () => {
  const { segs } = stripOf(files, orderOf(files), 600);
  const seg = segs.find((s) => s.path === 'src/send.ts')!;
  const k = seg.rows.findIndex((r) => r.left?.text.includes('assertSigned'));
  expect(rowOf(seg, seg.rows[k]!.left!.at)).toBe(k);
});
test('only names that nothing in the diff has any more are taken away', () => {
  expect(onlyGone(files, orderOf(files)).map(([name]) => name)).toEqual(['assertSigned']);
});
test('a marked word is only followed when it is a name', () => {
  expect(nameIn('send')).toBe('send');
  expect(nameIn('(order);')).toBeFalsy();
  expect(nameIn('const')).toBeFalsy();
});
