import './whole-file.css';
import type { Spot } from '../diff/File';
import { type Thread, ThreadBox } from '../diff/ThreadBox';
import { SpeechIcon } from '../Icons';
import { NoteCard, useTalk } from '../talk';
import { isWhole } from './whole';

/** In the head of a file, also of one that GitHub gives no text of. */
export function SayOnFile({ path }: { path: string }) {
  const { canComment, add } = useTalk();
  if (!canComment) return null;
  return (
    <button
      type="button"
      className="btn sm bare sayfile"
      title="Comment on the whole file"
      aria-label={`Comment on the whole file ${path}`}
      onClick={() => add(path, 0, 'RIGHT')}
    >
      <SpeechIcon />
    </button>
  );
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
