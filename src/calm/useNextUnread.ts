import { useRef } from 'react';
import { fileKey, type Pr } from '../model';
import { progress, toSee } from '../questions/seen';
import type { Since } from '../since';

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
    // A line that went away has no number of its own in the new file, so its file is shown from the top.
    jump(next.path, next.line.startsWith('RIGHT') ? Number(next.line.slice('RIGHT'.length)) : 0);
    return true;
  };
}
