import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeChecker } from '../src/typed/checker';
import { files } from '../src/typed/files';

type Said = { list?: string[]; brief?: { text: string }[]; code?: { path: string; line: number; text: string }[] };
type Plugin = { fills: string[]; run(pr: object): Said };

const checker = makeChecker(files());
const load = (name: string) => {
  const source = readFileSync(join(import.meta.dir, '../marketplace/plugins', name, 'plugin.ts'), 'utf8');
  // eslint-disable-next-line typescript-eslint/no-implied-eval -- runs what is in this repository, as the engine reads it
  return new Function(`return (${checker.check(source.trimEnd()).code!.trimEnd().replace(/;$/, '')}\n)`)() as Plugin;
};
const file = (path: string, added: string[], removed: string[] = []) => ({
  path,
  added,
  addedAt: added.map((_, i) => i + 5),
  removed,
  linesMissing: false,
});
type File = ReturnType<typeof file>;
/** Put together here, so that nothing in this file looks like a real one to a tool that searches for them. */
const made = (...parts: string[]) => parts.join('');
const block = Array.from({ length: 9 }, (_, i) => `const part${i} = sumOf(cart, ${i});`);

/** What each plugin speaks about, with a part of its words, and what comes close and has to stay quiet. */
const CASES: Record<string, { says: [string, ...File[]][]; quiet: File[][] }> = {
  'hidden-letters': {
    says: [
      ['One letter here that nobody', file('a.ts', ["role !== 'user\u200b'"])],
      ['changes the order', file('a.ts', ['// \u202e admin'])],
      ['looks like another one', file('a.ts', ['const p\u0430y = 1;'])],
      ['can hold a program', file('a.ts', [`const x = '${'\u{e0101}'.repeat(12)}';`])],
    ],
    quiet: [
      [file('a.ts', ["const all = '👨‍👩‍👧 ❤️ 1️⃣';", "const five = '5 μs';", "const word = 'می\u200cخواهم';"])],
      [{ ...file('a.ts', ['\ufeffconst a = 1;']), addedAt: [1] }],
    ],
  },
  'careful-migration': {
    says: [
      ['Data goes away', file('db/1.sql', ['drop table cards;'])],
      ['may ask for this column', file('db/1.sql', ['ALTER TABLE cards', '  DROP COLUMN hint;'])],
      ['uses the old name', file('db/1.sql', ['alter table cards rename to old_cards;'])],
      ['write the whole table', file('db/1.sql', ['alter table cards alter column id type bigint;'])],
      ['CONCURRENTLY', file('db/1.sql', ['create index one on cards (id);'])],
      ['NOT VALID', file('db/1.sql', ['alter table cards add constraint c check (n > 0);'])],
      ['USING INDEX', file('db/1.sql', ['alter table cards add constraint u unique (n);'])],
      ['Reads every row', file('db/1.sql', ['alter table cards alter column n set not null;'])],
      ['have no value', file('db/1.sql', ['alter table cards add column n int not null;'])],
      ['Changes every row', file('db/1.sql', ['update cards set n = 1;'])],
    ],
    quiet: [
      [file('db/1.sql', ['create table cards (id int);', 'create index one on cards (id);'])],
      [file('db/1.sql', ['create index concurrently one on cards (id);', '-- drop table cards;'])],
      [file('db/1.sql', ['alter table cards add constraint c check (n > 0) not valid;'])],
      [file('db/1.sql', ['alter index one rename to two;', 'update cards set n = 1 where id = 2;'])],
      [file('db/1.sql', ['alter table cards add column n int not null default 0;'])],
      [file('db/1/down.sql', ['drop table cards;']), file('notes.md', ['drop table cards;'])],
    ],
  },
  'workflow-watch': {
    says: [
      ['your secrets', file('.github/workflows/a.yml', ['  pull_request_target:'])],
      ['everything', file('.github/workflows/a.yml', ['permissions: write-all'])],
      ['May now write: contents', file('.github/workflows/a.yml', ['  contents: write'])],
      ['part of a command', file('.github/workflows/a.yml', ['- run: echo "${{ github.event.issue.title }}"'])],
      ['just downloaded', file('.github/workflows/a.yml', ['  curl https://example.com/a | sh'])],
      ['v2 can become other code', file('.github/workflows/a.yml', ['- uses: globex/ship@v2'])],
      ['green all the same', file('.github/workflows/a.yml', ['  continue-on-error: true'])],
    ],
    quiet: [
      [file('.github/workflows/a.yml', ['- uses: actions/checkout@v6', '- uses: acme/ship@v2', '- uses: ./ship'])],
      [file('.github/workflows/a.yml', [`- uses: globex/ship@${'a1'.repeat(20)}`, '  contents: read'])],
      [file('.github/workflows/a.yml', ['  TITLE: ${{ github.event.issue.title }}', '# pull_request_target:'])],
      [file('.github/workflows/a.yml', ['    contents: write'], ['  contents: write'])],
      [file('src/a.yml', ['  contents: write'])],
    ],
  },
  'new-settings': {
    says: [
      ['PAY_URL. Is it set', file('src/a.ts', ['connect(process.env.PAY_URL)'])],
      ['PAY_URL. Is it set', file('src/a.py', ['os.environ["PAY_URL"]'])],
      ['PAY_URL. Is it set', file('src/a.rs', ['env::var("PAY_URL")'])],
      [
        'PAY_URL. This pull request also',
        file('src/a.go', ['os.Getenv("PAY_URL")']),
        file('.env.example', ['PAY_URL=']),
      ],
    ],
    quiet: [
      [file('src/a.ts', ['if (process.env.NODE_ENV) {', '// process.env.PAY_URL'])],
      [file('src/a.ts', ['go(process.env.PAY_URL)'], ['process.env.PAY_URL'])],
      [file('src/a.test.ts', ['process.env.PAY_URL'])],
    ],
  },
  'quiet-errors': {
    says: [
      ['nobody hears', file('src/a.ts', ['} catch {}'])],
      ['nobody hears', file('src/a.ts', ['} catch (e) {', '}'])],
      ['nobody hears', file('src/a.ts', ['save().catch(() => {});'])],
      ['nobody hears', file('src/a.py', ['except ValueError:', '    pass'])],
    ],
    quiet: [
      [file('src/a.ts', ['} catch {', '  // The file is gone already.', '}'])],
      [file('src/a.ts', ['} catch (e) {', '  tell(e);', '}', 'on((size) => {', '});'])],
      [{ ...file('src/a.ts', ['} catch (e) {', '}']), addedAt: [5, 9] }],
      [file('src/a.test.ts', ['} catch {}'])],
    ],
  },
  'missing-translation': {
    says: [
      ['“pay” is new in en. No other', file('locales/en.json', ['  "pay": "Pay",'])],
      [
        '“pay” and 1 more are new in en, but not in ms',
        file('locales/en.json', ['  "pay": "Pay",', '  "back": "Back"', '  "help": "Help"']),
        file('locales/ms.json', ['  "help": "Bantuan"']),
      ],
      ['“pay” is changed in en', file('locales/en.json', ['  "pay": "Pay now",'], ['  "pay": "Pay",'])],
      ['the first language', file('app/values/strings.xml', ['<string name="pay">Pay</string>'])],
    ],
    quiet: [
      [file('locales/en.json', ['  "pay": "Pay"']), file('locales/ms.json', ['  "pay": "Bayar"'])],
      [file('src/en.ts', ['  "pay": "Pay"']), file('locales/en.json', [], ['  "pay": "Pay"'])],
    ],
  },
  'twice-the-same': {
    says: [['9 lines, the same as src/a.ts:5', file('src/a.ts', block), file('src/b.ts', block)]],
    quiet: [
      [file('src/a.ts', block), file('src/b.ts', block.slice(0, 7))],
      [file('src/a.ts', block), file('src/a.test.ts', block)],
      [
        file(
          'src/a.ts',
          Array.from({ length: 40 }, () => '}'),
        ),
      ],
    ],
  },
  'looks-real': {
    says: [
      ['a private key', file('src/a.ts', [made('-----BEGIN RSA PRIV', 'ATE KEY-----')])],
      ['a GitHub token', file('src/a.ts', [made('gh', 'p_', 'a1B2'.repeat(9))])],
      ['a card number', file('src/a.ts', [made('4539 5787', ' 6362 1486')])],
      ['identity number', file('src/a.test.ts', [made('900214', '-14-', '5678')])],
    ],
    quiet: [
      [file('src/a.ts', ['4242 4242 4242 4242', '4539 5787 6362 1487', '901314-14-5678', '900214-14-0000'])],
      [file('src/a.ts', ['const at = 1798644972244;', "see('https://example.com/a')"])],
      [file('bun.lock', [made('4539 5787', ' 6362 1486')])],
    ],
  },
};

const pr = (all: File[], title = 'Tidy') => ({ id: 7, repo: 'acme/web', title, by: 'kim', risk: null, files: all });
const words = (said: Said) => [...(said.code ?? []), ...(said.brief ?? [])].map((s) => s.text);

for (const [name, { says, quiet }] of Object.entries(CASES)) {
  const plugin = load(name);
  test.each(says)(`${name} says “%s”`, (text, ...all) => {
    const said = plugin.run(pr(all));
    expect(words(said)).toEqual([expect.stringContaining(text)]);
    // Only what it fills is drawn, and a row takes words of at most 24 letters.
    expect(plugin.fills.toSorted()).toEqual(Object.keys(said).toSorted());
    if (said.list) expect(said.list).toHaveLength(1);
    for (const word of said.list ?? []) expect(word.length).toBeLessThanOrEqual(24);
  });
  test.each(quiet.map((q, i) => [i, q] as const))(`${name} stays quiet, case %i`, (_, all) => {
    const said = plugin.run(pr(all));
    expect([words(said), said.list ?? []]).toEqual([[], []]);
  });
}

test('missing-translation says for each language what only that one has', () => {
  const said = load('missing-translation').run(
    pr([file('locales/en.json', ['  "pay": "Pay"']), file('locales/ms.json', ['  "help": "Bantuan"'])]),
  );
  expect(words(said)).toEqual(['“pay” is new in en, but not in ms.', '“help” is new in ms, but not in en.']);
});

test('looks-real never repeats what it found', () => {
  const secret = made('gh', 'p_', 'a1B2'.repeat(9));
  expect(JSON.stringify(load('looks-real').run(pr([file('src/a.ts', [`key = '${secret}'`])])))).not.toContain(secret);
});

test('ticket-numbers takes the ticket from the title, and not what only looks like one', () => {
  const of = (title: string) => load('ticket-numbers').run(pr([], title)).list;
  expect(of('PAY-208 Keep a card')).toEqual(['PAY-208']);
  expect(of('PAY-208, WEB-3 and WEB-4')).toEqual(['PAY-208', 'WEB-3']);
  expect(of('Read UTF-8 and SHA-256')).toEqual([]);
});
