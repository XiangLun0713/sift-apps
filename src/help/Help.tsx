import { useEffect, useRef, useState } from 'react';
import { Key } from '../Key';
import { HELP, isTaken, isYours, type KeyId, keyLabel, MOUSE } from '../keys';
import { holds } from '../search/filters';
import { Sheet } from '../Sheet';
import './help.css';

/** In the order of a review: you read before you decide. */
const EARLY = ['Move', 'Read'];
/** Without the numbers that you gave to something else. */
const inUse = (ids: KeyId[]) => ids.filter((id) => !isTaken(id));
const GROUPS = [...HELP.filter(([t]) => EARLY.includes(t)), ...HELP.filter(([t]) => !EARLY.includes(t))];
const IN_LOG: KeyId[] = ['previousPlace', 'nextPlace', 'scroll', 'whole'];

/** Every key, by what you are doing, and what the mouse can do. */
export function Help({ onClose }: { onClose(): void }) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => input.current?.focus(), []);
  const q = query.trim().toLowerCase();
  const isKey = (id: KeyId) => keyLabel(id).toLowerCase() === q;
  // A key you type is looked up as that key, not as a letter in every word.
  const byKey = GROUPS.some(([, rows]) => rows.some(([, ...ids]) => inUse(ids).some(isKey)));
  const fits = (title: string, what: string, ids: KeyId[] = []) =>
    byKey ? ids.some(isKey) : holds(`${title} ${what} ${ids.map(keyLabel).join(' ')}`, q);
  const keys = GROUPS.map(([title, rows]) => ({
    title,
    rows: rows.filter(([what, ...ids]) => inUse(ids).length && fits(title, what, inUse(ids))),
    log: title === 'Read' && fits(title, 'In an open log'),
  })).filter((g) => g.rows.length || g.log);
  const mouse = MOUSE.filter(([what, how]) => fits('With the mouse', `${what} ${how}`));
  return (
    <Sheet name="Keys" className="ask wide keyhelp" onClose={onClose}>
      <h3>Keys</h3>
      <input
        ref={input}
        className="field"
        value={query}
        placeholder="Find a key, or what it does"
        aria-label="Find a key"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          setQuery(e.target.value);
          list.current?.scrollTo({ top: 0 });
        }}
        onKeyDown={(e) => {
          const by = { ArrowDown: 60, ArrowUp: -60 }[e.key];
          if (!by) return;
          e.preventDefault();
          list.current?.scrollBy({ top: by });
        }}
      />
      <div className="scroll" ref={list}>
        <div className="keyset">
          {keys.map(({ title, rows, log }) => (
            <section key={title}>
              <h4>{title}</h4>
              <ul>
                {rows.map(([what, ...ids]) => (
                  <li key={what}>
                    <span className="mid">{what}</span>
                    <span className="k">
                      {ids.some(isYours) && <small>yours</small>}
                      {inUse(ids).map((id) => (
                        <Key key={id} id={id} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
              {log && <p className="mid">In an open log, {IN_LOG.map(keyLabel).join(' ')} work on the log.</p>}
            </section>
          ))}
          {mouse.length > 0 && (
            <section>
              <h4>With the mouse</h4>
              <ul>
                {mouse.map(([what, how]) => (
                  <li key={what}>
                    <span className="mid">{what}</span>
                    <span className="how">{how}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {!keys.length && !mouse.length && <p className="mid">No key fits this. Try another word.</p>}
      </div>
    </Sheet>
  );
}
