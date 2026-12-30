import './one-side.css';
import { type ReactNode, useRef } from 'react';
import { lineOf } from '../reading-aids/rows';
import { dragLines } from '../several/pick';
import { useTalk } from '../talk';
import type { Aids, Spot } from './File';

type Props = {
  path: string;
  aids: Aids | null;
  /** The only side with lines on it, which then has the whole width. `each` is one line in a row, whichever it is. */
  side: 'old' | 'new' | 'each' | null;
  children: ReactNode;
};
/** The lines of a file. It alone asks who may comment, because that is told again at every key, and the file is not drawn for it. */
export function Code({ path, aids, side: only, children }: Props) {
  const { canComment, add } = useTalk();
  /** The number you pressed last. With ⇧ the next one takes all lines from there. */
  const last = useRef<{ line: number; side: string } | null>(null);
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- one listener for every line, which can each be reached with ⇧↑ and ⇧↓
    <div
      className={`code${canComment ? ' ask-line' : ''}`}
      data-only={only ?? undefined}
      onPointerDown={(e) => {
        const cell = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('i[data-line]') : null;
        if (!canComment || !cell || e.button || e.shiftKey || (e.target as HTMLElement).closest('.gd')) return;
        const [from, side] = [Number(cell.dataset.line), cell.dataset.side as Spot['side']];
        dragLines(cell, e.currentTarget, (to) => {
          last.current = { line: from, side };
          add(path, to, side, { from });
        });
      }}
      onMouseDown={(e) => {
        // Text would be marked on the way. And an empty comment would go at once, and move the line away from the pointer.
        if (canComment && e.target instanceof HTMLElement && e.target.closest('i[data-line]')) e.preventDefault();
      }}
      onDoubleClick={(e) => {
        if (e.target instanceof HTMLElement && e.target.closest('.l2 > span'))
          aids?.onFollow(String(getSelection() ?? ''));
      }}
      onClick={(e) => {
        const on = e.target instanceof HTMLElement ? e.target : null;
        const row = on?.closest<HTMLElement>('.l2');
        if (row && on?.closest('.gd')) return aids?.onGuard(row);
        const cell = on?.closest<HTMLElement>('[data-line]');
        if (canComment && cell) {
          const [line, side] = [Number(cell.dataset.line), cell.dataset.side as Spot['side']];
          const from = e.shiftKey && last.current?.side === side ? last.current.line : line;
          if (from === line) last.current = { line, side };
          else getSelection()?.removeAllRanges();
          return add(path, line, side, { from, grow: from !== line });
        }
        const name = on?.closest<HTMLElement>('.nm')?.textContent;
        if (name && aids && getSelection()?.isCollapsed) return aids.onName(name);
        // Marking words with the mouse ends in a click too.
        const line = row && getSelection()?.isCollapsed ? lineOf(row, path) : null;
        if (line) aids?.onLine(line);
      }}
    >
      {children}
    </div>
  );
}
