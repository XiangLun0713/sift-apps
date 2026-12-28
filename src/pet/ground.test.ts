import { expect, test } from 'bun:test';
import { floorOf, JUMP, type Ledge, ledgesOf, type Place, route, type Win } from './ground';
import { type Body, born, isInTheWay, type Room, step } from './walk';

const SIZE = { width: 1400, height: 900 };
const win = (id: number, x: number, y: number, width: number, height: number): Win => ({ id, x, y, width, height });
const room = (windows: Win[], more: Partial<Room> = {}): Room => ({
  ...SIZE,
  windows,
  ledges: ledgesOf(windows, SIZE),
  ...more,
});
const way = (windows: Win[], to: Place, from: Place = 'floor', x = 20) => {
  const all = [floorOf(SIZE), ...ledgesOf(windows, SIZE)];
  const start = all.find((l) => l.place === from)!;
  return route(all, start, x, to)?.map((h) => h.ledge.place) ?? null;
};
const seen = (windows: Win[], place: Place) =>
  ledgesOf(windows, SIZE)
    .filter((l) => l.place === place)
    .map((l: Ledge) => [l.from, l.to, l.y]);
/** Lives on until something is so, and gives every moment. */
function until(b: Body, where: Room | ((b: Body, t: number) => Room), is: (b: Body) => boolean, seconds = 60) {
  const all = [b];
  for (let t = 0; t < seconds * 50; t++) {
    const last = all.at(-1)!;
    if (t && is(last)) return all;
    all.push(step(last, 0.02, t * 20, typeof where === 'function' ? where(last, t) : where, false, () => 0.7));
  }
  throw new Error(`It never happened. It is at ${JSON.stringify(all.at(-1))}`);
}
const LOW = win(1, 300, 700, 400, 150);

test('it can stand on the top edge of a window and on the lower edge inside it', () => {
  expect(seen([LOW], 'top 1')).toEqual([[312, 608, 700]]);
  expect(seen([LOW], 'in 1')).toEqual([[312, 608, 850]]);
});

test('an edge that another window covers is no ground, and what is left of it is', () => {
  const over = win(2, 450, 600, 100, 150);
  expect(seen([over, LOW], 'top 1')).toEqual([
    [312, 370, 700],
    [550, 608, 700],
  ]);
  // Below the other window it is open again.
  expect(seen([over, LOW], 'in 1')).toEqual([[312, 608, 850]]);
  expect(seen([win(2, 200, 600, 800, 299), LOW], 'top 1')).toEqual([]);
  // The one behind covers nothing.
  expect(seen([LOW, over], 'top 1')).toHaveLength(1);
});

test('a window in full screen has no top edge, and its lower edge is the floor', () => {
  const full = win(1, 0, 0, SIZE.width, SIZE.height + 40);
  expect(seen([full], 'top 1')).toEqual([]);
  expect(seen([full], 'in 1')).toEqual([[12, 1308, 900]]);
});

test('a window over two screens has only the part on this one, also when that is left of the main one', () => {
  expect(seen([win(1, -500, 400, 800, 200)], 'top 1')).toEqual([[0, 208, 400]]);
  expect(seen([win(1, 1200, 400, 800, 200)], 'top 1')).toEqual([[1212, 1320, 400]]);
  expect(seen([win(1, -900, 400, 800, 200)], 'top 1')).toEqual([]);
});

test('it jumps straight to a window that is low enough', () => {
  expect(way([LOW], 'top 1')).toEqual(['top 1']);
});

test('to one that is too high it takes another window as a step', () => {
  const high = win(2, 600, 700 - JUMP, 500, 60);
  expect(way([high], 'top 2')).toBeNull();
  expect(way([high, LOW], 'top 2')).toEqual(['top 1', 'top 2']);
});

test('there is no way over a covered step, or over a gap that is too wide', () => {
  const high = win(2, 600, 700 - JUMP, 500, 60);
  expect(way([win(3, 280, 640, 440, 100), high, LOW], 'top 2')).toEqual(['top 3', 'top 2']);
  expect(way([win(3, 280, 20, 440, 820), high, LOW], 'top 2')).toBeNull();
  expect(way([win(2, 1000, 480, 300, 60), LOW], 'top 2')).toBeNull();
});

test('down it can always go, however deep', () => {
  expect(way([win(1, 300, 100, 400, 100)], 'floor', 'top 1', 400)).toEqual(['floor']);
});

test('called to a window, it walks there, jumps on it and stays free to walk about', () => {
  const where = room([LOW], { goal: 1 });
  const all = until(born(where), where, (b) => b.went === 1);
  expect(all.at(-1)).toMatchObject({ on: 'top 1', y: 700 });
  expect(all.map((b) => b.does)).toContain('air');
  expect(all.every((b) => b.y <= SIZE.height && b.x >= 0)).toBe(true);
});

test('called to one that is too high, it goes over the step and arrives', () => {
  const where = room([win(2, 600, 700 - JUMP, 500, 60), LOW], { goal: 2 });
  const places = until(born(where), where, (b) => b.went === 2).map((b) => b.on);
  expect([...new Set(places)]).toEqual(['floor', 'top 1', 'top 2']);
});

test('when no way leads to the edge it goes inside, and without any way it carries on as before', () => {
  const tall = room([win(1, 300, 200, 400, 600)], { goal: 1 });
  expect(until(born(tall), tall, (b) => b.went === 1).at(-1)?.on).toBe('in 1');
  const nowhere = room([win(1, 300, 100, 400, 100)], { goal: 1 });
  expect(() => until(born(nowhere), nowhere, (b) => b.does === 'air', 20)).toThrow();
});

test('a window that goes away in the middle of the jump lets it fall to the floor', () => {
  const all = until(
    born(room([LOW])),
    (b) => (b.does === 'air' && b.vy > -200 ? room([], { goal: 1 }) : room([LOW], { goal: 1 })),
    (b) => b.does === 'dizzy' && b.y === SIZE.height,
  );
  expect(all.map((b) => b.does)).toContain('air');
  expect(all.at(-1)?.on).toBe('floor');
});

test('from the floor it goes into a window in full screen without a jump', () => {
  const where = room([win(1, 0, 0, SIZE.width, SIZE.height + 40)], { goal: 1 });
  const all = until(born(where), where, (b) => b.went === 1);
  expect(all.at(-1)?.on).toBe('in 1');
  expect(all.map((b) => b.does)).not.toContain('air');
});

const standing = (): Body => {
  const where = room([LOW], { goal: 1 });
  return until(born(where), where, (b) => b.went === 1).at(-1)!;
};

test('it rides along when its window moves, and stays on the edge when that gets smaller', () => {
  const b = standing();
  const moved = step(b, 0, 0, room([win(1, 500, 400, 400, 150)]));
  expect(moved).toMatchObject({ x: b.x + 200, y: 400, on: 'top 1' });
  const small = step({ ...b, x: 600 }, 0, 0, room([win(1, 300, 700, 150, 150)]));
  expect(small).toMatchObject({ x: 358, y: 700, on: 'top 1' });
});

test('it falls when its window closes, and when another one covers the edge', () => {
  for (const windows of [[], [win(2, 200, 600, 700, 200), LOW]]) {
    const all = until(standing(), room(windows), (b) => b.does === 'sit' && b.y > 700, 10);
    expect(all.at(-1)?.y).toBeGreaterThan(700);
  }
});

const inside = (more: Partial<Body> = {}): Body => ({
  ...{ ...standing(), on: 'in 1', x: 450, y: 850, does: 'sit', until: 1e9 },
  ...more,
});

test('inside a window it walks away from the pointer, and on the top edge it does not mind', () => {
  const at = (x: number, y: number) => room([LOW], { pointer: [x, y] });
  expect(step(inside(), 0.02, 0, at(440, 830))).toMatchObject({ does: 'walk', way: 1 });
  expect(step(inside(), 0.02, 0, at(540, 830))).toMatchObject({ does: 'walk', way: -1 });
  expect(step(inside(), 0.02, 0, at(440, 500)).does).toBe('sit');
  expect(step({ ...standing(), until: 1e9 }, 0.02, 0, at(standing().x + 30, 680)).does).toBe('sit');
  // In a corner it goes past the pointer.
  expect(step(inside({ x: 600 }), 0.02, 0, at(560, 830))).toMatchObject({ does: 'walk', way: -1 });
  // While it speaks or you are at it, it stays.
  expect(step(inside(), 0.02, 0, at(440, 830), true).does).toBe('sit');
});

test('it is in the way inside a window and on the floor in front of one, but not on top of one', () => {
  const full = win(2, 0, 0, SIZE.width, SIZE.height + 40);
  expect(isInTheWay(inside(), room([LOW]))).toBe(true);
  expect(isInTheWay(standing(), room([LOW, full]))).toBe(false);
  expect(isInTheWay(born(SIZE), room([LOW]))).toBe(false);
  expect(isInTheWay(born(SIZE), room([full]))).toBe(true);
});

test('while you are on another screen it takes no step, whatever it was called to', () => {
  const where = room([LOW], { goal: 1, quiet: true });
  let b: Body = { ...born(where), does: 'walk', until: 1e9 };
  for (let t = 1; t < 3000; t++) {
    b = step(b, 0.02, t * 20, where);
    expect(['sit', 'sleep']).toContain(b.does);
  }
  expect(b.x).toBe(20);
});
