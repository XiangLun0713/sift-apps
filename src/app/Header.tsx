import { FocusBar } from '../FocusBar';
import { FocusIcon, GearIcon, KeysIcon, SearchIcon, SyncIcon } from '../Icons';
import { Key } from '../Key';
import { keyLabel } from '../keys';
import { isPage } from '../shell/slots';
import { Update } from '../Update';
import { laterWords } from '../when';
import type { Sift } from './useSift';

/** The bar at the top. In focus mode it shows how far you are instead. */
export function Header({ sift, synced }: { sift: Sift; synced: string }) {
  const { queue, rows, moves, sheet, notices, news } = sift;
  const { status, count } = queue;
  if (rows.running)
    return (
      <FocusBar
        focus={rows.running}
        prs={new Map(queue.items.flatMap((i) => i.prs.map((p) => [p.key, p])))}
        onStep={moves.step}
        onClose={moves.leaveFocus}
      />
    );
  const failed = queue.queue?.queue?.failed.length;
  const stuck = status?.problem && !status.syncing;
  const later = !status?.syncing && status?.later;
  const last = `${status?.problem ? 'Sync failed, last' : 'Synced'} ${synced}`;
  const next = later && laterWords(later, new Date(queue.now));
  const said = status?.syncing ? 'Syncing' : next && (!stuck || later.limited) ? next : last;
  const why = later && later.limited ? 'GitHub was asked too often and says to wait' : stuck && status.problem;
  const tip = [why, next && last, next && said !== next && next, `Sync now ${keyLabel('sync')}`];
  return (
    <header id="bar" data-tauri-drag-region>
      <div className="lights" data-tauri-drag-region>
        <div className="seg">
          {(
            [
              ['queue', 'To review', count],
              ['mine', 'Yours', queue.mine.length],
            ] as const
          ).map(([v, name, n]) => (
            <button
              type="button"
              key={v}
              aria-pressed={rows.view === v && !isPage(rows.selected)}
              title={`${v === 'queue' ? 'PRs to review' : 'Your PRs'} ${keyLabel(v)}`}
              onClick={() => moves.show(v)}
            >
              {name}
              <b>{n}</b>
            </button>
          ))}
        </div>
      </div>
      <button type="button" id="find" onClick={() => sheet.setPanel('search')}>
        <SearchIcon />
        <span>Search or jump to a PR</span>
        <Key id="search" />
      </button>
      <div className="right">
        <span className="h">
          {failed
            ? `${failed} PRs could not be read`
            : status?.reading
              ? `Claude is reading ${status.reading} ${status.reading === 1 ? 'PR' : 'PRs'}`
              : ''}
        </span>
        <Update onSay={notices.say} />
        <button
          type="button"
          className={`btn bare sync${status?.syncing ? ' on' : ''}`}
          aria-label="Sync with GitHub"
          data-tip={tip.filter(Boolean).join(' · ')}
          onClick={queue.sync}
        >
          <SyncIcon />
          <span className={stuck ? 'minus' : ''}>{said}</span>
        </button>
        <button
          type="button"
          className="btn bare ico"
          aria-label="Focus mode"
          data-tip={`Focus mode ${keyLabel('focus')}`}
          onClick={moves.startFocus}
        >
          <FocusIcon />
        </button>
        <button
          type="button"
          className="btn bare ico"
          aria-label="Keyboard shortcuts"
          data-tip={`Shortcuts ${keyLabel('help')}`}
          onClick={() => sheet.setPanel('help')}
        >
          <KeysIcon />
        </button>
        <button
          type="button"
          className={`btn bare ico${news.fresh ? ' fresh' : ''}`}
          aria-label="Settings"
          aria-describedby={news.fresh ? 'fresh' : undefined}
          data-tip={`Settings ${keyLabel('settings')}${news.fresh ? " · See what's new" : ''}`}
          aria-expanded={isPage(rows.selected)}
          onClick={() => moves.openSettings()}
        >
          <GearIcon />
          {news.fresh && (
            <span id="fresh" hidden>
              See what's new
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
