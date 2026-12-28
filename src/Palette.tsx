import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, type FoundPr, type PrRef } from './api';
import { Chevron, Grain } from './bits';
import type { ToolId } from './home/tools';
import type { PinState } from './home/usePins';
import { PinIcon } from './Icons';
import { Key } from './Key';
import { type KeyId, keyLabel, pressed } from './keys';
import { isWrapped, pasted, type Spot, toAddress } from './links/address';
import { nameOf } from './model';
import type { Risk } from './risk';
import { foundFits, holds, toQuery } from './search/filters';
import { type Group, hopGroup, inGroups, type Part } from './search/groups';
import { type Here, look } from './search/results';
import { useTagged } from './search/tags';
import { type Ask, useAsk } from './search/useAsk';
import { Sheet } from './Sheet';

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
  /** What it is about, which says its heading. An action when it is left out. */
  group?: Group;
  /** The tool it is, which can be pinned from here. */
  tool?: ToolId;
  /** Used in most reviews, so it is listed before you type. The rest is listed once you do. */
  often?: boolean;
  /** The search stays open. */
  stays?: boolean;
  run?(): void;
};
type Props = {
  commands: Command[];
  pins: PinState;
  prs: Here[];
  /** What is typed already when it opens. */
  start?: string;
  onPr(pr: PrRef & { spot?: Spot | null }): void;
  onAsk: Ask;
  onClose(): void;
  onHelp(): void;
};

const refName = (p: PrRef) => `${p.repo} #${p.number}`;

const hits = (c: Command, query: string) => holds(`${c.name} ${c.note ?? ''} ${query ? (c.also ?? '') : ''}`, query);

/** Search for PRs and actions. An action with choices opens its own menu. */
export function Palette({ commands, pins, prs, start = '', onPr, onAsk, onClose, onHelp }: Props) {
  const [menu, setMenu] = useState<Command | null>(null);
  const [query, setQuery] = useState(start);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const own = useId();
  const q = query.trim().toLowerCase();
  const byKey = (c: Command) => !!q && !!c.key && keyLabel(c.key).toLowerCase() === q;
  const asked = useMemo(() => toQuery(menu ? '' : query), [menu, query]);
  const actions = (menu?.menu ?? commands).filter(
    (c) =>
      !asked.narrow && (!!menu || !!q || c.often || (!!c.tool && c.tool === pins.offer)) && (byKey(c) || hits(c, q)),
  );
  const first = [...actions.filter(byKey), ...actions.filter((c) => !byKey(c) && c.name.toLowerCase() === q)];
  const linked = pasted(query);
  const tagged = useTagged(prs, asked);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a plugin can answer while you search
  const local = useMemo(() => look(prs, asked), [prs, asked, tagged]);
  const [remote, setRemote] = useState<{ q: string; all: FoundPr[]; error: string }>({ q: '', all: [], error: '' });
  // What it opened with is in Sift itself, so GitHub is asked only once you type.
  const wanted = !menu && query !== start && !linked.length && !isWrapped(q) && !asked.here && q.length > 1 ? q : '';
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
    run: () => onPr(p),
  }));
  const plain = !menu && !linked.length && !isWrapped(q);
  const { said, rows: asks } = useAsk(plain ? onAsk : null, query, asked, (typed) => {
    setQuery(typed);
    setAt(0);
  });
  // The choices of a menu keep their order.
  const parts: Part[] = menu
    ? [{ title: null, rows: actions }]
    : inGroups({
        first,
        prs: [...direct, ...local.prs],
        commands: actions.filter((c) => !first.includes(c)),
        lines: local.lines,
        asks,
        far: others,
      });
  const found = parts.flatMap((p) => p.rows);
  const enter = (next: Command | null) => {
    setMenu(next);
    setQuery('');
    setAt(Math.max(0, next?.menu?.findIndex((c) => c.on) ?? 0));
    input.current?.focus();
  };
  const run = (c: Command | undefined) => {
    if (!c) return;
    // It has nothing to do on this PR, so all you can do is pin it.
    if (c.tool && !c.menu && !c.run) return pins.pin(c.tool, !pins.pinned(c.tool));
    if (c.tool) pins.used(c.tool);
    if (c.menu) return enter(c);
    if (!c.stays) onClose();
    c.run?.();
  };
  useEffect(() => input.current?.focus(), []);
  const latest = useRef({ pins, shown: false });
  latest.current = { pins, shown: latest.current.shown || (!!pins.offer && found.some((c) => c.tool === pins.offer)) };
  // Before it shows, so that no row comes later. Once you have seen the offer it is over.
  useLayoutEffect(() => {
    latest.current.pins.look();
    return () => {
      if (latest.current.shown) latest.current.pins.offered();
    };
  }, []);
  useEffect(() => {
    document.querySelector('#pal .o.on')?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- any of these changes which row is the chosen one
  }, [at, query, menu]);
  return (
    <Sheet name="Search" id="pal" onClose={onClose}>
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
          aria-activedescendant={found[at] && `${own}${at}`}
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
            if (pressed(e) === 'pin') {
              e.preventDefault();
              const tool = found[at]?.tool;
              if (tool) pins.pin(tool, !pins.pinned(tool));
              return;
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setAt((i) => (found.length ? (i + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length : 0));
            }
            // A menu has no groups, so there Tab still reaches the way back.
            if (e.key === 'Tab' && !menu) {
              e.preventDefault();
              if (parts.length) setAt(hopGroup(parts, at, e.shiftKey ? -1 : 1));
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
        {parts.map(({ title, rows }) => (
          <section key={title} aria-label={title ?? undefined}>
            {title && <h3 className="from2">{title}</h3>}
            {rows.map((c) => {
              const i = found.indexOf(c);
              return (
                <Fragment key={c.id ?? `${c.name}${c.note ?? ''}`}>
                  {c.line && <div className="hrl" />}
                  <div className="orow">
                    <button
                      type="button"
                      id={`${own}${i}`}
                      className={`o${i === at ? ' on' : ''}`}
                      onClick={() => run(c)}
                    >
                      <span className="ck">{c.risk !== undefined ? <Grain risk={c.risk} /> : c.on ? '✓' : ''}</span>
                      <span className={`z${c.code ? ' mono' : ''}`}>{c.name}</span>
                      {c.tool && c.tool === pins.offer ? (
                        <span className="mid">You use this often. Pin it?</span>
                      ) : (
                        c.note && <span className="dim">{c.note}</span>
                      )}
                      {c.menu ? <Chevron /> : c.key && <Key id={c.key} />}
                    </button>
                    {c.tool && (
                      <button
                        type="button"
                        className="pinit"
                        aria-label="Pin"
                        aria-describedby={`${own}${i}`}
                        aria-pressed={pins.pinned(c.tool)}
                        title={`${pins.pinned(c.tool) ? 'Put it away' : 'Keep it on screen'} ${keyLabel('pin')}`}
                        onClick={() => {
                          pins.pin(c.tool!, !pins.pinned(c.tool!));
                          input.current?.focus();
                        }}
                      >
                        <PinIcon />
                      </button>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </section>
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
    </Sheet>
  );
}
