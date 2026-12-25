import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type FoundPr, type PrRef } from './api';
import { Chevron, Grain } from './bits';
import { Key } from './Key';
import { HELP, type KeyId, keyLabel } from './keys';
import { isWrapped, pasted, toAddress } from './links/address';
import { nameOf } from './model';
import type { Risk } from './risk';
import { foundFits, holds, toQuery } from './search/filters';
import { type Here, look } from './search/results';
import { type Ask, useAsk } from './search/useAsk';

export type Command = {
  /** For rows whose name and note can be the same as another's. */
  id?: string;
  name: string;
  key?: KeyId;
  note?: string;
  also?: string;
  on?: boolean;
  line?: boolean;
  risk?: Risk | null;
  menu?: Command[];
  /** The name is code. */
  code?: boolean;
  /** The search stays open. */
  stays?: boolean;
  run?(): void;
};
type Props = {
  commands: Command[];
  prs: Here[];
  onPr(pr: PrRef): void;
  onAsk: Ask;
  onClose(): void;
  onHelp(): void;
};

const refName = (p: PrRef) => `${p.repo} #${p.number}`;

const hits = (c: Command, query: string) => holds(`${c.name} ${c.note ?? ''} ${query ? (c.also ?? '') : ''}`, query);

/** Search for PRs and actions. An action with choices opens its own menu. */
export function Palette({ commands, prs, onPr, onAsk, onClose, onHelp }: Props) {
  const [menu, setMenu] = useState<Command | null>(null);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();
  const byKey = (c: Command) => !!q && !!c.key && keyLabel(c.key).toLowerCase() === q;
  const asked = useMemo(() => toQuery(menu ? '' : query), [menu, query]);
  const actions = (menu?.menu ?? commands)
    .filter((c) => !asked.narrow && (byKey(c) || hits(c, q)))
    .sort((a, b) => Number(byKey(b)) - Number(byKey(a)));
  const linked = pasted(query);
  const local = useMemo(() => look(prs, asked), [prs, asked]);
  const [remote, setRemote] = useState<{ q: string; all: FoundPr[]; error: string }>({ q: '', all: [], error: '' });
  const wanted = !menu && !linked.length && !isWrapped(q) && !asked.here && q.length > 1 ? q : '';
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const t = setTimeout(
      () =>
        api.find(wanted).then(
          (all) => {
            if (live) setRemote({ q: wanted, all, error: '' });
          },
          (e) => {
            if (live) setRemote({ q: wanted, all: [], error: String(e) });
          },
        ),
      350,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [wanted]);
  const busy = !!wanted && remote.q !== wanted;
  // The last answer stays while the next one is on its way, but only what still fits.
  const others: Command[] = (wanted ? remote.all : [])
    // One that is in your lists but does not show above was found by words only GitHub knows.
    .filter((p) => !local.shown.has(nameOf(p.owner, p.repo, p.number).toLowerCase()) && (!busy || foundFits(asked, p)))
    .map((p) => ({
      id: `github:${nameOf(p.owner, p.repo, p.number)}`,
      name: p.title,
      note: `${refName(p)} · ${p.author}${p.state === 'open' ? '' : ` · ${p.state}`}`,
      run: () => onPr(p),
    }));
  const direct: Command[] = linked.map((p) => ({
    name: `Open ${refName(p)}`,
    note: p.owner,
    run: () => onPr({ owner: p.owner, repo: p.repo, number: p.number }),
  }));
  const plain = !menu && !linked.length && !isWrapped(q);
  const { said, rows: asks } = useAsk(plain ? onAsk : null, query, asked, (typed) => {
    setQuery(typed);
    setAt(0);
  });
  const found = [...direct, ...actions, ...local.prs, ...local.lines, ...asks, ...others];
  const firstLine = local.lines.length ? direct.length + actions.length + local.prs.length : -1;
  const firstOther = others.length ? found.length - others.length : -1;
  const enter = (next: Command | null) => {
    setMenu(next);
    setQuery('');
    setAt(Math.max(0, next?.menu?.findIndex((c) => c.on) ?? 0));
    input.current?.focus();
  };
  const run = (c: Command | undefined) => {
    if (!c) return;
    if (c.menu) return enter(c);
    if (!c.stays) onClose();
    c.run?.();
  };
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    document.querySelector('#pal .o.on')?.scrollIntoView({ block: 'nearest' });
  }, [at, query, menu]);
  return (
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet" id="pal" role="dialog" aria-label="Search">
        <div className="pq">
          {menu && (
            <button type="button" className="btn sm bare back" aria-label="Back" onClick={() => enter(null)}>
              <Chevron />
            </button>
          )}
          <input
            ref={input}
            value={query}
            placeholder={menu ? menu.name : 'Any PR, code or action, or risk:high from:kim'}
            aria-label="Search"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              if (e.target.value.trim() === '?') return onHelp();
              setQuery(e.target.value);
              setAt(0);
            }}
            onPaste={(e) => {
              // A link can sit behind words, and one from Outlook holds more than its address.
              const all = pasted(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html'));
              if (!all.length) return;
              e.preventDefault();
              setQuery(all.map(toAddress).join(' '));
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setAt((i) => (found.length ? (i + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length : 0));
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                run(found[at]);
              }
              if (e.key === 'Escape' || (e.key === 'Backspace' && !query && menu)) {
                e.preventDefault();
                if (menu) enter(null);
                else onClose();
              }
            }}
          />
        </div>
        <div className="res scroll">
          {found.map((c, i) => (
            <div key={c.id ?? `${c.name}${c.note ?? ''}`}>
              {c.line && <div className="hrl" />}
              {i === firstLine && <p className="from2">In the code</p>}
              {i === firstOther && <p className="from2">On GitHub</p>}
              <button type="button" className={`o${i === at ? ' on' : ''}`} onClick={() => run(c)}>
                <span className="ck">{c.risk !== undefined ? <Grain risk={c.risk} /> : c.on ? '✓' : ''}</span>
                <span className={`z${c.code ? ' mono' : ''}`}>{c.name}</span>
                {c.note && <span className="dim">{c.note}</span>}
                {c.menu ? <Chevron /> : c.key && <Key id={c.key} />}
              </button>
            </div>
          ))}
          {said?.missed && (
            <p className="because" style={{ padding: '4px 18px' }}>
              {said.missed}
            </p>
          )}
          {said?.note && (
            <p className="mid" style={{ padding: '8px 18px' }}>
              {said.note}
            </p>
          )}
          {(busy || remote.error || !found.length) && (
            <p className="mid" style={{ padding: '8px 18px' }}>
              {busy
                ? 'Searching GitHub'
                : wanted && remote.error
                  ? `GitHub could not be searched. ${remote.error}`
                  : found.length
                    ? ''
                    : asked.hint || 'No match.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const IN_LOG: KeyId[] = ['previousPlace', 'nextPlace', 'scroll', 'whole'];
export const Help = ({ onClose }: { onClose(): void }) => (
  <div
    className="veil"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div className="sheet ask wide" role="dialog" aria-label="Keys">
      <h3>Keys</h3>
      <div className="keyset">
        {HELP.map(([title, list]) => (
          <section key={title}>
            <h4>{title}</h4>
            <ul>
              {list.map(([what, ...ids]) => (
                <li key={what}>
                  <span className="mid">{what}</span>
                  <span>
                    {ids.map((id) => (
                      <Key key={id} id={id} />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mid" style={{ marginTop: 12 }}>
        Click a line number to comment on that line. Drag the edges between columns to resize them. Double-click an edge
        to put it back. Drag a section of the brief by its name, or move it with ⌥↑ and ⌥↓. In an open log,{' '}
        {IN_LOG.map(keyLabel).join(' ')} work on the log.
      </p>
    </div>
  </div>
);
