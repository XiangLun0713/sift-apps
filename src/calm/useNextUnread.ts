import { useRef } from 'react';
import { type ChangedFile, fileKey, type Pr } from '../model';
import { toRows } from '../patch';
import { progress, toSee } from '../questions/seen';
import type { Since } from '../since';

/** Where a changed line stands in the patch of its file, from 0 to 1. */
function spotOf(f: ChangedFile, line: string): number {
  for (const r of toRows(f.patch ?? '')) {
    if ('gap' in r) continue;
    const { left, right, at } = r;
    if (`RIGHT${right?.new}` === line || (left?.type === '-' && `LEFT${left.old}` === line))
      return Number(at.toFixed(4));
  }
  return 0;
}

/** Goes to the next changed line that has not been on your screen. False when there is none, or when it was there already and does not go there `again`. */
export function useNextUnread(
  pr: Pr | undefined,
  since: Since | null,
  viewed: Record<string, boolean>,
  jump: (path: string, at: number) => void,
) {
  /** Where it went last. A line that can't be shown must not hold you there. */
  const last = useRef('');
  return (again = false) => {
    if (!pr?.files) return false;
    const { left } = progress(fileKey(pr.raw), toSee(pr.files, since), (path) => !!viewed[`${pr.key}|${path}`]);
    const all = [...left].map(([path, lines]) => ({ path, line: lines[0]!, id: `${pr.key} ${path} ${lines[0]}` }));
    const next = all[(all.findIndex((x) => x.id === last.current) + 1) % all.length];
    if (!next || (!again && next.id === last.current)) return false;
    last.current = next.id;
    jump(
      next.path,
      spotOf(
        pr.files.find((f) => f.path === next.path)!,
        next.line,
      ),
    );
    return true;
  };
}
