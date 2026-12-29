import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { repoOf } from '../reading-aids/guard';
import { written } from '../talk';
import { type Script, scriptFor } from './script';

const EMPTY: Script = { id: '', say: '', find: '', ends: '', repo: null };

export type Making = ReturnType<typeof useMaking>;
/** The script you are writing or changing, and the line of the comment it comes from. */
export function useMaking({ rows, review, pane, sheet, notices }: Sift) {
  const [now, setNow] = useState<{ script: Script; about: { path: string; line: number } | null }>({
    script: EMPTY,
    about: null,
  });
  const open = (script: Script, about: typeof now.about = null) => {
    setNow({ script, about });
    sheet.setPanel(sheetOf('judgement'));
  };
  /** The comment you are on, or else the last one you wrote or kept. */
  const fromComment = () => {
    const { pr } = rows;
    const all = written(review.draft).filter((n) => n.path && n.line);
    const note = all.find((n) => n.id === pane.stop) ?? all.at(-1);
    if (!pr?.files || !note?.path)
      return notices.say('Write or keep a comment on a line first. Then it can be a script.');
    // A script only looks at new lines, so a comment on a removed one has no line to find again.
    const about = note.side === 'RIGHT' ? { path: note.path, line: note.line } : null;
    open(scriptFor(note, repoOf(pr), pr.files), about);
  };
  return { ...now, fromComment, write: () => open(EMPTY), change: (s: Script) => open(s) };
}
