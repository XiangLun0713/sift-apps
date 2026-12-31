import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { CONNECTIONS } from '../ai/page';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { SearchIcon } from '../Icons';
import { Key } from '../Key';
import { syncedWords } from '../when';
import { RoomIcon } from './RoomIcon';
import { findSettings, type Found, roomsOf } from './rooms';
import { sticks } from './sticks';
import './settings.css';

const row = () => document.querySelector<HTMLElement>('#rows [aria-current=true]');
const settingAt = (setting: string) =>
  setting ? document.querySelector<HTMLElement>(`#brief [data-setting="${CSS.escape(setting)}"]`) : null;
/** Puts the cursor on the setting you asked for, or on the name of its page, so that both work from the keyboard. */
function toAim(setting: string) {
  const at = settingAt(setting);
  if (!at) return row()?.focus();
  for (let d = at.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  at.scrollIntoView({ block: 'center' });
  // Lit for a moment, because a page has many settings that look alike.
  at.classList.remove('aimed');
  void at.offsetWidth;
  at.classList.add('aimed');
  (at.querySelector<HTMLElement>(':is(input,button,select):not(:disabled)') ?? row())?.focus({ preventScroll: true });
}

const ON_FOUND = '#rows .foundset';
function step(e: KeyboardEvent, by: number) {
  const all = [...document.querySelectorAll<HTMLElement>(ON_FOUND)];
  const at = all.indexOf(document.activeElement as HTMLElement) + by;
  e.preventDefault();
  e.stopPropagation();
  if (at < 0) document.querySelector<HTMLElement>('#findset')?.focus();
  else all[at]?.focus();
}

type FoundProps = { found: Found[]; typed: string; onOpen(f: Found): void };
const FoundList = ({ found, typed, onOpen }: FoundProps) =>
  found.length ? (
    <section aria-label="Found">
      {found.slice(0, 12).map((f) => (
        <button
          type="button"
          key={`${f.page.id} ${f.setting}`}
          className="row one foundset"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') step(e, 1);
            if (e.key === 'ArrowUp') step(e, -1);
          }}
          onClick={() => onOpen(f)}
        >
          <span className="t">{f.setting || f.page.name}</span>
          <span className="onpage">{f.setting ? f.page.name : 'Page'}</span>
        </button>
      ))}
    </section>
  ) : (
    <p className="nofound">No setting is called “{typed}”.</p>
  );

type Props = { sift: Sift; features: Features };
/** The settings in place of the PRs: a box to find one, who you are, and a short list. It has no foot, because all of that is about your PRs. */
export const PageList = ({ sift: { rows, moves, queue }, features }: Props) => {
  const { selected } = rows;
  const { aim } = moves;
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const rooms = roomsOf(features.pages);
  const groups = [...new Set(rooms.map((r) => r.group))];
  const found = findSettings(features.pages, typed);
  const open = (f: Found) => moves.openPage(f.page.id, f.setting);
  // ↑ and ↓ went to another page, and what had the cursor may be gone with the last one.
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the row to go to is the one just selected
  useEffect(() => toAim(''), [selected]);
  // After the row, because it may ask for one setting on the page.
  useEffect(() => {
    toAim(aim.setting);
    const page = document.querySelector('#brief');
    if (!aim.setting || settingAt(aim.setting) || !page) return;
    // Some rows are there only once the Mac has answered.
    const seen = new MutationObserver(() => {
      if (!settingAt(aim.setting)) return;
      seen.disconnect();
      toAim(aim.setting);
    });
    seen.observe(page, { childList: true, subtree: true });
    const late = setTimeout(() => seen.disconnect(), 3000);
    return () => {
      clearTimeout(late);
      seen.disconnect();
    };
  }, [aim]);
  return (
    <nav id="list" className="setlist" aria-label="Settings pages">
      <div id="lhead">
        <button type="button" className="btn bare back" onClick={moves.leavePage}>
          <Chevron />
          Back to your PRs <Key id="close" />
        </button>
        <label className="findset">
          <SearchIcon />
          <input
            ref={box}
            id="findset"
            type="text"
            aria-label="Find a setting"
            placeholder="Find a setting"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') step(e, 1);
              if (e.key === 'Enter' && found[0]) open(found[0]);
              if (e.key === 'Escape' && typed) {
                e.stopPropagation();
                setTyped('');
              }
            }}
          />
          {typed && (
            <button
              type="button"
              aria-label="Clear"
              onClick={() => {
                setTyped('');
                box.current?.focus();
              }}
            >
              ×
            </button>
          )}
        </label>
      </div>
      <div id="rows" className="scroll">
        {typed.trim() ? (
          <FoundList found={found} typed={typed.trim()} onOpen={open} />
        ) : (
          <>
            {queue.me && (
              <button type="button" className="mecard" onClick={() => moves.openPage(CONNECTIONS, 'GitHub')}>
                <span className="face" aria-hidden="true">
                  {queue.me[0]!.toUpperCase()}
                </span>
                <b>{queue.me}</b>
                <span>GitHub, synced {syncedWords(queue.status?.synced_at ?? null, new Date(queue.now))}</span>
              </button>
            )}
            {groups.map((group) => (
              <section key={group} aria-label={group || 'Start'}>
                {group && (
                  <h2 ref={sticks} className="grp">
                    {group}
                  </h2>
                )}
                {rooms
                  .filter((r) => r.group === group)
                  .map((r) => {
                    const here = r.pages.some((p) => p.id === selected);
                    return (
                      <button
                        type="button"
                        key={r.id}
                        className="row setroom"
                        aria-current={here}
                        // Tab goes from the name you are on to its page. ↑ and ↓ go through the names.
                        tabIndex={here ? 0 : -1}
                        onClick={() => !here && moves.openPage(r.pages[0]!.id)}
                      >
                        <RoomIcon id={r.id} />
                        <span className="t">{r.name}</span>
                      </button>
                    );
                  })}
              </section>
            ))}
            {queue.status && <p className="version">Sift {queue.status.version}</p>}
          </>
        )}
      </div>
    </nav>
  );
};
