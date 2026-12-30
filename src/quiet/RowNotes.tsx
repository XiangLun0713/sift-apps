import type { RowNote } from '../patch';

type Props = { notes: RowNote[]; onGo?(path: string, at: number): void };
/** The facts above a line. One that is about another place leads there. */
export const RowNotes = ({ notes, onGo }: Props) =>
  notes.map(({ text, to }) =>
    to && onGo ? (
      <button
        type="button"
        key={text}
        className="hr rownote"
        title={`Go to ${to.path}`}
        onClick={() => onGo(to.path, to.at)}
      >
        {text}
      </button>
    ) : (
      <div key={text} className="hr rownote">
        {text}
      </div>
    ),
  );
