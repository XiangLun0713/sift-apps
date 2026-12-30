import { expect, test } from 'bun:test';
import { Guard } from './guard';

const watch = (gaps: number[]) => {
  const guard = new Guard();
  for (const g of gaps) guard.saw(g);
  return guard;
};
const slow = Array<number>(10).fill(200);

test('a scene that stays too slow is drawn coarser, and then stands still', () => {
  expect(watch(slow)).toMatchObject({ scale: 0.4, tired: false });
  expect(watch([...slow, ...slow])).toMatchObject({ scale: 0.4, tired: true });
});
test('a hiccup changes nothing', () => {
  expect(watch([...slow.slice(1), 16, ...slow.slice(1)])).toMatchObject({ scale: 0.75, tired: false });
});
