import type { ReactNode } from 'react';
import { isCore, type Layout } from './layouts';

/** A small drawing of a layout, made from the layout itself. */
export function Mini({ layout: l }: { layout: Layout }) {
  const part = (id: string): ReactNode => {
    const box = (
      <i key={id} className={isCore(id) ? id : 'extra'} style={{ flex: id === 'code' ? 5 : id === 'list' ? 2 : 3 }} />
    );
    if (id !== 'code' || !l.bottom.length || l.bottom.includes('code')) return box;
    return (
      <span key={id} className="down" style={{ flex: 5 }}>
        {box}
        <span style={{ flex: 3 }}>{l.bottom.map(part)}</span>
      </span>
    );
  };
  const wide = (ids: string[]) => ({ flex: ids.includes('code') ? 5 : ids.includes('list') ? 2 : 3 });
  const middle = l.way === 'one' ? l.middle.filter((id) => id === 'code') : l.middle;
  const main = (
    <>
      {l.way === 'over' && middle.length > 0 ? (
        <span className="down" style={wide(middle)}>
          {middle.map(part)}
        </span>
      ) : (
        middle.map(part)
      )}
      {l.right.length > 0 && (
        <span className="down" style={wide(l.right)}>
          {l.right.map(part)}
        </span>
      )}
    </>
  );
  return (
    <span className="mini" aria-hidden="true">
      {l.left.length > 0 && (
        <span className="down" style={wide(l.left)}>
          {l.left.map(part)}
        </span>
      )}
      {l.bottom.includes('code') ? (
        <span className="down" style={{ flex: 8 }}>
          <span style={{ flex: 3 }}>{main}</span>
          <span style={{ flex: 3 }}>{l.bottom.map(part)}</span>
        </span>
      ) : (
        main
      )}
    </span>
  );
}
