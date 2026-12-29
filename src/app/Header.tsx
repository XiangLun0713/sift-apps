import { FocusBar } from '../FocusBar';
import { FocusIcon, GearIcon, KeysIcon, SearchIcon, SyncIcon } from '../Icons';
import { Key } from '../Key';
import { keyLabel, KEYS } from '../keys';
import { barNeeds } from '../panels/narrow';
import { isPage } from '../shell/slots';
import { spaceItems } from '../spaces/spaceItems';
import { Update } from '../Update';
import { laterWords } from '../when';
import './bar.css';
import { type BarItem, BarMenu } from './BarMenu';
import { useBelow } from './useBelow';
import { useCommand } from './useCommand';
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

/** Your two lists. While you hold ⌘, the key of each stands where its count was. */
function Lists({ sift: { queue, rows, moves, sheet } }: { sift: Sift }) {
  const keyed = useCommand() && !sheet.panel;
  return (
    <div className={`seg lists${keyed ? ' keyed' : ''}`}>
      {(
        [
          ['queue', 'To review', queue.count],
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
          <span>
            <b>{n}</b>
            {/* Not the key you gave it yourself: that one works without ⌘. */}
            <kbd aria-hidden="true">{KEYS[v].label}</kbd>
          </span>
        </button>
      ))}
    </div>
  );
}

/** The bar at the top. In focus mode it shows how far you are instead. */
export function Header({ sift, synced }: { sift: Sift; synced: string }) {
  const { queue, rows, moves, sheet, notices, news, spaces } = sift;
  const { status } = queue;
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
  const said = status?.syncing ? 'Syncing' : next && (!stuck || later.limited) ? next : last;
  const why = later && later.limited ? 'GitHub was asked too often and says to wait' : stuck && status.problem;
  const tip = [why, next && last, next && said !== next && next, `Sync now ${keyLabel('sync')}`];
  const buttons: BarItem[] = [
    ...(tight && spaces.many ? [{ name: `Workspace: ${spaces.name}`, run: () => spaces.open(null) }] : []),
    { name: 'Focus mode', id: 'focus', icon: <FocusIcon />, run: moves.startFocus },
    { name: 'Keyboard shortcuts', id: 'help', icon: <KeysIcon />, run: () => sheet.setPanel('help') },
    {
      name: 'Settings',
      id: 'settings',
      icon: <GearIcon />,
      run: () => moves.openSettings(),
      open: isPage(rows.selected),
      news: news.fresh ? "See what's new" : undefined,
    },
  ];
  return (
    <header id="bar" className={tight ? 'tight' : undefined} data-tauri-drag-region>
      <div className="lights" data-tauri-drag-region>
        <Lists sift={sift} />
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
        {spaces.many && !tight && (
          <BarMenu name={`Workspace: ${spaces.name}`} className="btn bare space" items={spaceItems(spaces)}>
            <span>{spaces.name}</span>
          </BarMenu>
        )}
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
        {tight ? <BarMenu items={buttons} /> : buttons.map((b) => <BarButton key={b.name} {...b} />)}
      </div>
    </header>
  );
}
