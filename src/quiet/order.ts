import type { ChangedFile } from '../model';
import { kindOf } from '../risk';
import { tally } from './lay';

const base = (path: string) => path.slice(path.lastIndexOf('/') + 1);
/** The name that a file and its test share. */
const stem = (path: string) =>
  base(path)
    .replace(/\.(?:test|spec)\./, '.')
    .replace(/^test_|_test(?=\.)/, '')
    .replace(/\.\w+$/, '');
const RANK = { code: 0, test: 1, doc: 2, generated: 3 };

const known = new WeakMap<ChangedFile[], number[]>();
/**
 * The files in the order to read them, by their place in the PR: the most to read first, each test after the file it
 * tests, then documents, and last what nobody has to read. The same PR always gives the same order.
 */
export function orderOf(files: ChangedFile[]): number[] {
  const had = known.get(files);
  if (had) return had;
  const all = files.map((f, i) => {
    const { read, quiet } = tally(f);
    return { i, stem: stem(f.path), rank: f.patch && !read && quiet ? 4 : RANK[kindOf(f.path)], read };
  });
  all.sort((a, b) => a.rank - b.rank || b.read - a.read || a.i - b.i);
  const out = all.filter((x) => x.rank !== 1);
  for (const t of all.filter((x) => x.rank === 1).reverse()) {
    const own = out.findIndex((x) => x.rank === 0 && x.stem === t.stem);
    out.splice(own >= 0 ? own + 1 : out.findLastIndex((x) => x.rank < 2) + 1, 0, t);
  }
  const order = out.map((x) => x.i);
  known.set(files, order);
  return order;
}
