import { expect, test } from 'bun:test';
import { minutes } from '../focus';
import type { ChangedFile, Pr } from '../model';
import { rate, riskInQuestion, RULES } from '../risk';
import { findingsOf } from './index';
import { leaves } from './leaves';

/** A file from its diff lines, each starting with a space, a plus or a minus. */
const diff = (path: string, lines: string[], from = 1): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l[0] === '+').length,
  del: lines.filter((l) => l[0] === '-').length,
  patch: [`@@ -${from},9 +${from},9 @@`, ...lines].join('\n'),
});
const of = (...files: ChangedFile[]) => rate(files, RULES);
const says = (...lines: string[]) => findingsOf([diff('src/a.ts', lines)], () => true).map((f) => f.says);
const tested = diff('src/a.test.ts', ["+test('adds up', () => {});"]);

const ROUTES = [
  " router.get('/admin/orders', requireUser, requireRole('support'), async (req, res) => {",
  '   res.json(await orders.between(req.query.from, req.query.to));',
  ' });',
  '+',
];
const open = "+router.get('/admin/orders/export', requireUser, async (req, res) => {";
const send = "+  res.type('text/csv').send(toCsv(rows, ['id', 'email', 'address', 'total']));";

test('an export that lacks the check of the route above it is high, and says why before its size', () => {
  expect(of(diff('src/orders.ts', [...ROUTES, open, send, '+});'], 10))).toEqual({
    risk: 'high',
    was: 'medium',
    why: [
      "This new route has no requireRole('support'), and the one at line 10 has",
      'Sends email and address to a file',
      '4 lines of shipped code, without tests',
    ],
  });
});

test('with the check it is medium, and still says what leaves', () => {
  const kept = open.replace('requireUser,', "requireUser, requireRole('support'),");
  expect(of(diff('src/orders.ts', [...ROUTES, kept, send, '+});']))).toEqual({
    risk: 'medium',
    why: ['Sends email and address to a file', '4 lines of shipped code, without tests'],
  });
});

test('personal details or secrets in a log, in analytics or on the device are high, also with a test', () => {
  for (const line of [
    'console.log(user.email);',
    'log.info(`paid by ${user.phoneNumber}`);',
    "logger.debug('signed in %s', password);",
    "analytics.track('Signed up', { email: user.email });",
    "localStorage.setItem('key', accessToken);",
  ])
    expect(of(diff('src/a.ts', [`+${line}`]), tested)).toMatchObject({ risk: 'high', was: 'low' });
});

test('words about them, whether they are there, and what is made from them say nothing', () => {
  for (const line of [
    "console.log('email sent');",
    'log.info(`sent ${count} emails`);',
    "log.warn('No key', { found: !!apiKey });",
    'log.info(mask(user.email));',
    "log.info('done', { emailSent: true, tokens });",
    'Math.log(address);',
    '// console.log(user.email);',
    'const email = user.email;',
  ])
    expect([line, says(`+${line}`)]).toEqual([line, []]);
});

test('a log is found however far in it stands', () => {
  for (const space of ['', '  ', '\t\t'])
    expect(says(`+${space}log.info(user.email);`)).toEqual(['Sends email to a log']);
});

test('a call that goes on over more lines is read as one', () => {
  expect(says('+logger.info({', '+  id: user.id,', '+  email: user.email,', '+});')).toEqual(['Sends email to a log']);
  // The body of a function is not what it was called with.
  expect(says('+async function response.send(', '+  email,', '+) {', '+  return 1;')).toEqual([]);
});

test('what the code did before, and what only moved, is not found', () => {
  expect(says("-log.info('a', user.email);", "+log.info('b', user.email);")).toEqual([]);
  expect(says("-  log.info('a', user.email);", ' if (x) {', "+    log.info('a', user.email);")).toEqual([]);
  expect(says("-log.info('a', user.email);", "+log.info('b', user.email);", '+log.info(user.email);')).toHaveLength(1);
});

test('a line that moves to another file is not found there', () => {
  const line = 'log.info(user.email);';
  expect(of(diff('src/a.ts', [`-${line}`]), diff('src/b.ts', [`+  ${line}`])).was).toBeUndefined();
});

test('a protection that is turned off is found, and only one that surely opens a door is loud', () => {
  expect(of(diff('src/a.ts', ['+const agent = new Agent({ rejectUnauthorized: false });']), tested)).toMatchObject({
    risk: 'high',
    why: ['Stops checking who is at the other end', '1 line of shipped code, with tests'],
  });
  expect(of(diff('src/a.ts', ["+res.header('Access-Control-Allow-Origin', '*');"]), tested)).toMatchObject({
    risk: 'medium',
    was: 'low',
  });
  expect(says("+res.header('Access-Control-Allow-Origin', 'https://acme.example');")).toEqual([]);
});

test('a protection is found in whatever letters its language writes it', () => {
  for (const line of [
    "+process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';",
    '+  InsecureSkipVerify: true,',
    "+headers.set('ACCESS-CONTROL-ALLOW-ORIGIN', '*');",
  ])
    expect(says(line), line).toHaveLength(1);
});

test('a letter that only looks like a k changes nothing about what is found', () => {
  // This is the sign for kelvin, whose small form is a plain k.
  expect(of(diff('src/a.ts', ['+\u212Ares.send(user.email);']), tested).risk).toBe('medium');
});

test('the check against forged forms turned off is found by that line alone', () => {
  expect(of(diff('src/a.ts', ['+app.use({ csrf: false });']), tested).risk).toBe('high');
});

test('tests, scripts and lines written by a machine are not looked at', () => {
  const line = '+console.log(user.email);';
  expect(of(diff('scripts/a.ts', [line]))).toEqual({ risk: 'low', why: ['Only scripts changed'] });
  expect(of(diff('src/b.test.ts', [line])).risk).toBe('low');
  expect(says(`+${'a'.repeat(400)}console.log(user.email);`)).toEqual([]);
});

test('findings never lower a rating, and the question about a stack keeps its words', () => {
  const files = [diff('src/auth/a.ts', ['+console.log(user.email);'])];
  expect(of(...files)).toEqual({
    risk: 'high',
    why: ['Sign-in and permissions', 'Sends email to a log', '1 line of shipped code, without tests'].slice(0, 2),
  });
  const found = [diff('src/a.ts', ['+console.log(user.email);'])];
  expect(riskInQuestion({ ...of(...found), files: found })).toBe('medium');
});

test('a name is known by its words, however it is written', () => {
  const what = (name: string) => leaves(`console.log(${name})`)?.says;
  expect(['userEmail', 'user_email', 'EMAIL'].map(what)).toEqual(Array(3).fill('Sends email to a log'));
  expect(['emailCount', 'ipAddress', 'tokens', 'keyboard'].map(what)).toEqual(Array(4).fill(undefined));
});

/** Twenty lines go further in, under a new condition. */
const deeper = diff('src/cart.ts', [
  ...Array.from({ length: 20 }, (_, i) => `-  const a${i} = total(item, ${i});`),
  '+  if (item) {',
  ...Array.from({ length: 20 }, (_, i) => `+    const a${i} = total(item, ${i});`),
  '+  }',
]);

test('the size says how much there is to read when most of it is quiet', () => {
  expect(of(deeper)).toEqual({
    risk: 'medium',
    why: ['42 lines of shipped code, 2 of them to read, without tests'],
  });
});

const pr = (files: ChangedFile[], risk: Pr['risk'] = 'medium') =>
  ({ files, risk, lines: files.reduce((n, f) => n + f.add + f.del, 0), reading: null }) as unknown as Pr;
test('the minutes go by what there is to read', () => {
  const code = (n: number) => [
    diff(
      'src/a.ts',
      Array.from({ length: n }, (_, i) => `+  step${i}(${i});`),
    ),
  ];
  expect(minutes(pr(code(2)))).toBe(1);
  expect(minutes(pr(code(300)))).toBe(6);
  expect(minutes(pr(code(2), 'high'))).toBe(5);
  expect(minutes(pr([diff('bun.lock', Array(900).fill('+x'))]))).toBe(7);
  expect(minutes(pr(code(5000)))).toBe(20);
});
