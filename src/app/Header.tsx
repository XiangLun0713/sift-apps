import { FocusBar } from '../FocusBar';
import { FocusIcon, GearIcon, KeysIcon, SearchIcon, SyncIcon } from '../Icons';
import { Key } from '../Key';
import { keyLabel } from '../keys';
import { barNeeds } from '../panels/narrow';
import { isPage } from '../shell/slots';
import { spaceItems } from '../spaces/spaceItems';
import { Ready } from '../update/Ready';
import { laterWords } from '../when';
import './bar.css';
import { type BarItem, BarMenu } from './BarMenu';
import { useBelow } from './useBelow';
import type { Sift } from './useSift';

function BarButton({ name, id, icon, run, open, news }: BarItem) {
  return (
    <button
      type="button"
      className={`btn bare ico${news ? ' fresh' : ''}`}
      aria-label={name}
      aria-describedby={news && 'fresh'}
      data-tip={`${name === 'Keyboard shortcuts' ? 'Shortcuts' : name}${id ? ` ${keyLabel(id)}` : ''}${news ? ` · ${news}` : ''}`}
      aria-expanded={open}
      onClick={run}
    >
      {icon}
      {news && (
        <span id="fresh" hidden>
          {news}
        </span>
      )}
    </button>
  );
}

/** The bar at the top. In focus mode it shows how far you are instead. */
export function Header({ sift, synced }: { sift: Sift; synced: string }) {
  const { queue, rows, moves, sheet, news, spaces, updates, pins } = sift;
  const { status, count } = queue;
  const { text } = sift.look;
  const tight = useBelow(barNeeds(text) + (spaces.many ? 12 * text : 0));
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
  const off = later && later.at === null;
  const said = status?.syncing
    ? 'Syncing'
    : off
      ? `${last}, checks off`
      : next && (!stuck || later.limited)
        ? next
        : last;
  const why = later && later.limited ? 'GitHub was asked too often and says to wait' : stuck && status.problem;
  const tip = [why, next && last, next && said !== next && next, `Sync now ${keyLabel('sync')}`];
  /** Yours is a place to go to once you have one. */
  const views = pins.has('views') || queue.mine.length > 0 || rows.view === 'mine';
  // A warning is never put away, so the button stands there when something went wrong.
  const wrong = stuck || (later && later.limited);
  const all: (BarItem | false)[] = [
    ...(tight && spaces.many ? [{ name: `Workspace: ${spaces.name}`, run: () => spaces.open(null) }] : []),
    pins.has('focus') && { name: 'Focus mode', id: 'focus', icon: <FocusIcon />, run: moves.startFocus },
    pins.has('keys') && {
      name: 'Keyboard shortcuts',
      id: 'help',
      icon: <KeysIcon />,
      run: () => sheet.setPanel('help'),
    },
    pins.has('settings') && {
      name: 'Settings',
      id: 'settings',
      icon: <GearIcon />,
      run: () => moves.openSettings(),
      open: isPage(rows.selected),
      news: news.fresh ? "See what's new" : undefined,
    },
  ];
  const buttons = all.filter((b) => !!b);
  return (
    <header id="bar" className={tight ? 'tight' : undefined} data-tauri-drag-region>
      <div className="lights" data-tauri-drag-region>
        {views && (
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
        )}
      </div>
      <button type="button" id="find" onClick={() => sheet.setPanel('search')}>
        <SearchIcon />
        <span>{pins.all ? 'Search or jump to a PR' : 'Search, or see all tools'}</span>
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
        <Ready updates={updates} />
        {spaces.many && !tight && (
          <BarMenu name={`Workspace: ${spaces.name}`} className="btn bare space" items={spaceItems(spaces)}>
            <span>{spaces.name}</span>
          </BarMenu>
        )}
        {pins.has('sync') || wrong ? (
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
        ) : (
          <span className="synced">{said}</span>
        )}
        {!buttons.length ? null : tight ? (
          <BarMenu items={buttons} />
        ) : (
          buttons.map((b) => <BarButton key={b.name} {...b} />)
        )}
      </div>
    </header>
  );
}
