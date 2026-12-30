import './whole-file.css';
import { memo } from 'react';
import type { Spot } from '../diff/File';
import { type Thread, ThreadBox } from '../diff/ThreadBox';
import { SpeechIcon } from '../Icons';
import { NoteCard, useTalk } from '../talk';
import { isWhole } from './whole';

type SayProps = { path: string; add: ReturnType<typeof useTalk>['add'] };
/** Apart, because going to another place tells every file, and this stays the same. */
const Say = memo(({ path, add }: SayProps) => (
  <button
    type="button"
    className="btn sm bare sayfile"
    title="Comment on the whole file"
    aria-label={`Comment on the whole file ${path}`}
    onClick={() => add(path, 0, 'RIGHT')}
  >
    <SpeechIcon />
  </button>
));
/** In the head of a file, also of one that GitHub gives no text of. */
export function SayOnFile({ path }: { path: string }) {
  const { canComment, add } = useTalk();
  return canComment && <Say path={path} add={add} />;
}

/** What was said about the file and not about a line of it, above its first line. */
export function FileTalk({ threads, spots }: { threads: Thread[]; spots: Spot[] }) {
  const [said, yours] = [threads.filter(isWhole), spots.filter((s) => !s.line)];
  if (!said.length && !yours.length) return null;
  return (
    <div className="filetalk">
      {said.map((t) => (
        <ThreadBox key={t.id} t={t} />
      ))}
      {yours.map((n) => (
        <NoteCard key={n.id} id={n.id} />
      ))}
    </div>
  );
}
