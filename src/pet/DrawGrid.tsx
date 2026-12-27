import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import { DUCK, HIGH, type Ink, INKS, LEGS, WIDE } from './look';
import { Cells } from './PetArt';
import { TOOLS } from './usePets';

type Cell = [x: number, y: number];
const EMPTY = '.'.repeat(WIDE * HIGH);
const MOST_UNDO = 60;
const put = (cells: string, [x, y]: Cell, tool: string) => {
  if (x < 0 || y < 0 || x >= WIDE || y >= HIGH) return cells;
  const i = y * WIDE + x;
  return cells.slice(0, i) + tool + cells.slice(i + 1);
};
/** A fast pointer skips cells, so the ones between are filled too. */
function line(cells: string, [ax, ay]: Cell, [bx, by]: Cell, tool: string) {
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
  let next = cells;
  for (let i = 0; i <= n; i++)
    next = put(next, [Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n)], tool);
  return next;
}
const ARROWS: Record<string, Cell> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Draws a pet cell by cell, with the mouse or with the arrows and Space. */
export function DrawGrid({ cells, onChange }: { cells: string; onChange(cells: string): void }) {
  const [tool, setTool] = useState<string>('y');
  const [cursor, setCursor] = useState<Cell>([12, 9]);
  const [undo, setUndo] = useState<string[]>([]);
  const latest = useRef({ cells, onChange });
  latest.current = { cells, onChange };
  const endStroke = useRef(() => {});
  useEffect(() => () => endStroke.current(), []);

  const remember = () => {
    const { cells: before } = latest.current;
    setUndo((o) => [...o, before].slice(-MOST_UNDO));
  };
  const draw = (next: string) => {
    latest.current.cells = next;
    latest.current.onChange(next);
  };
  const start = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    const r = e.currentTarget.getBoundingClientRect();
    const cellAt = (at: { clientX: number; clientY: number }): Cell => [
      Math.floor(((at.clientX - r.left) / r.width) * WIDE),
      Math.floor(((at.clientY - r.top) / r.height) * HIGH),
    ];
    let last = cellAt(e);
    remember();
    setCursor(last);
    draw(put(latest.current.cells, last, tool));
    const move = (at: globalThis.PointerEvent) => {
      const now = cellAt(at);
      if (now[0] === last[0] && now[1] === last[1]) return;
      draw(line(latest.current.cells, last, now, tool));
      last = now;
    };
    const end = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
    };
    endStroke.current = end;
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const by = ARROWS[e.key];
    if (!by && e.key !== ' ') return;
    // These keys would also go through the settings pages.
    e.preventDefault();
    e.stopPropagation();
    if (by)
      return setCursor(([x, y]) => [
        Math.max(0, Math.min(WIDE - 1, x + by[0])),
        Math.max(0, Math.min(HIGH - 1, y + by[1])),
      ]);
    if (e.repeat) return;
    remember();
    draw(put(latest.current.cells, cursor, tool));
  };
  const replace = (next: string) => {
    remember();
    draw(next);
  };
  const [x, y] = cursor;
  const here = TOOLS[cells[y * WIDE + x] as keyof typeof TOOLS];
  return (
    <div className="draw">
      <button
        type="button"
        className="drawgrid"
        aria-label="Drawing of 24 by 18 cells. The arrow keys move, Space paints."
        onPointerDown={start}
        onKeyDown={key}
      >
        <svg viewBox="0 3 96 72" shapeRendering="crispEdges" aria-hidden="true">
          <defs>
            <pattern id="petcells" width="8" height="8" y="3" patternUnits="userSpaceOnUse">
              <path d="M0 0h4v4h-4zM4 4h4v4h-4z" fill="var(--hover)" />
            </pattern>
          </defs>
          <rect y="3" width="96" height="72" fill="url(#petcells)" />
          <Cells cells={cells} has={() => true} />
          <path d={`M0 ${LEGS * 4 + 3}H96`} stroke="var(--mid)" strokeWidth=".4" strokeDasharray="1.6 1.2" />
          <rect className="drawat" x={x * 4 + 0.3} y={y * 4 + 3.3} width="3.4" height="3.4" />
        </svg>
      </button>
      <output className="mid">
        Column {x + 1}, row {y + 1}: {here === 'Rubber' ? 'empty' : here}
      </output>
      <fieldset className="inks" aria-label="Colour">
        {Object.entries(TOOLS).map(([k, name]) => (
          <button
            type="button"
            key={k}
            className={k === '.' ? 'btn sm' : 'ink'}
            style={k === '.' ? undefined : { background: INKS[k as Ink].colour }}
            aria-label={name}
            title={name}
            aria-pressed={tool === k}
            onClick={() => setTool(k)}
          >
            {k === '.' && name}
          </button>
        ))}
      </fieldset>
      <div className="petasks">
        <button
          type="button"
          className="btn sm"
          disabled={!undo.length}
          onClick={() => {
            draw(undo.at(-1)!);
            setUndo((o) => o.slice(0, -1));
          }}
        >
          Undo
        </button>
        <button type="button" className="btn sm" onClick={() => replace(EMPTY)}>
          Clear
        </button>
        <button type="button" className="btn sm" onClick={() => replace(DUCK)}>
          Start from the duck
        </button>
      </div>
      <p className="mid">Draw it looking right. What is below the dashed line becomes its legs.</p>
    </div>
  );
}
