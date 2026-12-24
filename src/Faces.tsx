import { useState } from 'react';
import type { Reaction } from './api';
import { useTalk } from './talk';

const FACES: Record<string, string> = {
  THUMBS_UP: '👍',
  THUMBS_DOWN: '👎',
  LAUGH: '😄',
  HOORAY: '🎉',
  CONFUSED: '😕',
  HEART: '❤️',
  ROCKET: '🚀',
  EYES: '👀',
};
const words = (content: string) => content.toLowerCase().replace('_', ' ');

export function Faces({ id, reactions }: { id: string; reactions: Reaction[] }) {
  const { react } = useTalk();
  const [open, setOpen] = useState(false);
  return (
    <div className="faces">
      {reactions.map((r) => (
        <button
          type="button"
          key={r.content}
          aria-pressed={r.mine}
          aria-label={`${words(r.content)}, ${r.count}`}
          onClick={() => react(id, r.content)}
        >
          {FACES[r.content]} {r.count}
        </button>
      ))}
      {open ? (
        Object.entries(FACES)
          .filter(([c]) => !reactions.some((r) => r.content === c))
          .map(([c, face]) => (
            <button
              type="button"
              key={c}
              aria-label={words(c)}
              onClick={() => {
                setOpen(false);
                react(id, c);
              }}
            >
              {face}
            </button>
          ))
      ) : (
        <button
          type="button"
          className="more"
          title="Add a reaction"
          aria-label="Add a reaction"
          onClick={() => setOpen(true)}
        >
          ☺︎
        </button>
      )}
    </div>
  );
}
