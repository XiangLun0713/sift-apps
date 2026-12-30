import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import { oddOnes, wantsText } from './odd';

const file = (path: string, lines: string[], from = 1): ChangedFile => ({
  path,
  status: 'modified',
  add: 1,
  del: 0,
  patch: [`@@ -${from},9 +${from},9 @@`, ...lines].join('\n'),
});
const JS = 'src/routes/orders.ts';
const says = (lines: string[], path = JS) => oddOnes([file(path, lines)]).map((o) => [o.line, o.missing]);
const LIST = " router.get('/admin/orders', requireUser, requireRole('support'), async (req, res) => {";

test('a new route without the check of the one above it is named, with the line that has it', () => {
  const [one, ...more] = oddOnes([
    file(JS, [LIST, ' });', "+router.get('/admin/orders/export', requireUser, async (req, res) => {", '+});']),
  ]);
  expect(more).toEqual([]);
  expect(one).toMatchObject({ path: JS, line: 3, missing: "requireRole('support')", near: { line: 1 } });
});

test('an address counts in whatever quotes it stands', () => {
  for (const q of ['"', '`']) {
    const [near, come] = [LIST, "+router.get('/admin/orders/export', requireUser, show);"].map((l) =>
      l.replaceAll("'", q),
    );
    expect(says([near!, ' });', come!]), q).toEqual([[3, `requireRole(${q}support${q})`]]);
  }
});

test('nothing is said when the check is there, also over more lines or with another role', () => {
  expect(says([LIST, "+router.post('/admin/orders', requireUser, requireRole('boss'), save);"])).toEqual([]);
  expect(
    says([
      LIST,
      '+router.post(',
      "+  '/admin/orders/x',",
      '+  requireUser,',
      "+  requireRole('a'),",
      '+  save,',
      '+);',
    ]),
  ).toEqual([]);
});

test('a route in another place, or beside neighbours that do not agree, is not odd', () => {
  expect(says([LIST, "+router.get('/health', (req, res) => res.send('ok'));"])).toEqual([]);
  expect(
    says([LIST, " router.get('/admin/help', show);", "+router.get('/admin/news', (req, res) => res.send('ok'));"]),
  ).toEqual([]);
});

test('one neighbour without the check is enough to keep quiet, also when the closest one has it', () => {
  expect(says([" router.get('/admin/help', show);", LIST, ' });', "+router.get('/admin/news', show);"])).toEqual([]);
});

test('only what keeps people out counts', () => {
  expect(says([" app.get('/a/b', cache(60), show);", "+app.get('/a/c', show);"])).toEqual([]);
  expect(says([" app.get('/a/b', optionalAuth, show);", "+app.get('/a/c', show);"])).toEqual([]);
  // The last one is what the route does, whatever its name is.
  expect(says([" app.get('/a/b', showUser);", "+app.get('/a/c', show);"])).toEqual([]);
});

test('a route that was there before is not new, also when it came from another file', () => {
  const was = file('src/old.ts', ["-router.get('/admin/orders/export', requireUser, show);"]);
  const now = file(JS, [LIST, ' });', "+router.get('/admin/orders/export', requireUser, show);"]);
  expect(oddOnes([was, now])).toEqual([]);
});

test('a route that stays and loses its check is named, and one that gets another is not', () => {
  const was = "-router.get('/admin/orders', requireUser, requireRole('support'), show);";
  expect(oddOnes([file(JS, [was, "+router.get('/admin/orders', requireUser, show);"])])).toMatchObject([
    { line: 1, missing: "requireRole('support')", near: { line: 1, was: true } },
  ]);
  expect(says([was, "+router.get('/admin/orders', requireUser, requireScope('orders'), show);"])).toEqual([]);
});

test('a route that checks in its own code is not odd', () => {
  const route = "+router.get('/admin/orders/export', requireUser, async (req, res) => {";
  expect(says([LIST, ' });', route, '+  if (!isAdmin(req.user)) return res.status(403).end();', '+});'])).toEqual([]);
  // What the next route does says nothing about this one.
  const next = [" router.get('/news', (req, res) => {", '   if (!isAdmin(req.user)) return;', ' });'];
  expect(says([LIST, ' });', route, '+  res.send(all());', '+});', ...next])).toHaveLength(1);
});

test('a call that asks for a route is none', () => {
  expect(says([LIST, "+api.get('/admin/orders/export');", "+api.post('/admin/orders', { id });"])).toEqual([]);
});

test('marks above a function count the same, in any language', () => {
  const kotlin = [
    ' @PreAuthorize("hasRole(\'SUPPORT\')")',
    ' @GetMapping("/orders")',
    ' fun list() = orders.all()',
    '+@GetMapping("/orders/export")',
    '+fun export() = orders.csv()',
  ];
  expect(says(kotlin, 'src/Orders.kt')).toEqual([[4, '@PreAuthorize("hasRole(\'SUPPORT\')")']]);
});

test('a neighbour that the diff leaves out is found in the whole file, and only in the right version of it', () => {
  const f = file(JS, [' });', "+router.get('/admin/orders/export', requireUser, show);"], 40);
  expect(wantsText(f)).toBe(true);
  expect(oddOnes([f])).toEqual([]);
  const text = [...Array(39).fill(''), '});', "router.get('/admin/orders/export', requireUser, show);"];
  text[9] = LIST.trim();
  text[10] = '});';
  expect(oddOnes([f], new Map([[JS, text.join('\n')]]))).toMatchObject([{ line: 41, near: { line: 10 } }]);
  expect(oddOnes([f], new Map([[JS, `\n${text.join('\n')}`]]))).toEqual([]);
});
