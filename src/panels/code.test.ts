import { expect, test } from 'bun:test';
import { fromCode, LONGEST_CODE, START, toCode } from './code';
import { fromLine, hide, move, preset, toLine } from './layouts';
import { COMMENTS } from './places';

const today = preset('today');
const line = toLine(hide(move(today, 'plugins/Count files', 'right'), COMMENTS));
const names = { 'plugins/Count files': 'Count files', [COMMENTS]: 'Comments' };
const encode = (raw: unknown) => START + Buffer.from(JSON.stringify(raw)).toString('base64');

test('a layout comes back from its code, with its name and what its panels are called', () => {
  const layout = { name: 'Früh, 早上 🌅', line, names };
  expect(fromCode(toCode(layout))).toEqual(layout);
  expect(fromCode(`  ${toCode(layout)}\n`)).toEqual(layout);
});

test('a layout keeps its pins, and a code from before pins has none', () => {
  const layout = { name: 'Evening', line, names };
  expect(fromCode(toCode({ ...layout, pins: ['sort', 'take'] }))).toEqual({ ...layout, pins: ['sort', 'take'] });
  expect(fromCode(toCode({ ...layout, pins: 'all' }))!.pins).toBe('all');
  expect(fromCode(encode({ n: 'Evening', l: line, p: names, k: 'approve' }))).toEqual(layout);
});

test('a broken or too long code gives nothing', () => {
  const good = toCode({ name: 'Evening', line, names });
  for (const code of [
    '',
    'hello',
    START,
    good.slice(START.length),
    good.slice(0, -9),
    `pet1-${good.slice(START.length)}`,
    `${START}%%%`,
    `${START}${btoa('\xff\xfe')}`,
    encode(null),
    encode([]),
    encode('x'),
    encode({ n: 'Evening' }),
    encode({ n: 'Evening', l: 4 }),
    encode({ n: 'Evening', l: 'left=list|middle=brief|way=beside' }),
    encode({ n: 'Evening', l: 'left=list|middle=brief,code|way=round' }),
    encode({ n: 'Evening', l: line, p: { x: 'y'.repeat(LONGEST_CODE) } }),
  ])
    expect(fromCode(code), code.slice(0, 60)).toBeNull();
});

test('a hostile code brings nothing but a layout and plain names', () => {
  const l = `${line}|bottom=constructor,__proto__,stack/layers|run=alert(1)|at=deep`;
  const p = `{"plugins/Count files":"Comments","${COMMENTS}":"Nothing","constructor":"${'\u202e'}<b>Approve</b>\\n${'x'.repeat(90)}","own/other":"Not in it","__proto__":{"a":1}}`;
  const raw = `{"n":"${'a'.repeat(90)}","l":"${l}","p":${p},"id":"today","own":{"today":"x"},"code":"pr => []"}`;
  const came = fromCode(START + Buffer.from(raw).toString('base64'))!;
  expect(Object.keys(came)).toEqual(['name', 'line', 'names']);
  expect(came.name).toBe('a'.repeat(40));
  expect(came.line).not.toMatch(/run|alert|at=|stack/);
  expect(fromLine(came.line)!.bottom).toEqual(['constructor', '__proto__']);
  expect(Object.entries(came.names).sort()).toEqual([
    ['__proto__', '__proto__'],
    ['constructor', `<b>Approve</b>${'x'.repeat(26)}`],
    [COMMENTS, 'Comments'],
    ['plugins/Count files', 'Count files'],
  ]);
});

test('a layout without a name still gets one', () => {
  expect(fromCode(encode({ n: ' \n ', l: line }))!.name).toBe('Layout');
});
