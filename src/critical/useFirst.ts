import { useCallback, useState } from 'react';
import type { ChangedFile, Pr, RawPr } from '../model';
import { fileKey } from '../model';
import { useSetting } from '../settings';
import { changedLines, FEW, type Level } from './plan';

/** How you left the code of one version of a PR: the choice above it, and the rows you opened by hand. */
export type Opened = { level: Level; rows: Record<string, ReadonlySet<number>> };
const START: Opened = { level: 'critical', rows: {} };

export type First = ReturnType<typeof useFirst>;
/** The trial that opens the critical code first: whether it is on, and what you opened in each PR until Sift closes. */
export function useFirst() {
  const [on, setOn] = useSetting('critical', false);
  const [by, setBy] = useState<Record<string, Opened>>({});
  const of = (raw: RawPr) => by[fileKey(raw)] ?? START;
  /** Whether it has anything to do. A small PR looks as it always did. */
  const covers = (files: ChangedFile[] | null | undefined) => on && !!files && changedLines(files) > FEW;
  /** Choosing again closes what you opened by hand. */
  const choose = useCallback(
    (all: RawPr[], level: Level) =>
      setBy((o) => ({ ...o, ...Object.fromEntries(all.map((r) => [fileKey(r), { level, rows: {} }])) })),
    [],
  );
  const open = useCallback(
    (raw: RawPr, path: string, rows: number[]) =>
      setBy((o) => {
        const was = o[fileKey(raw)] ?? START;
        const now = new Set([...(was.rows[path] ?? []), ...rows]);
        return { ...o, [fileKey(raw)]: { ...was, rows: { ...was.rows, [path]: now } } };
      }),
    [],
  );
  return { on, setOn, by, of, covers, coversPr: (pr: Pr | undefined) => covers(pr?.files), choose, open };
}
