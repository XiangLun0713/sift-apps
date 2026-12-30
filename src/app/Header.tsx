import { by } from '../ai/services';
import { PlacesBar } from '../calm/PlacesBar';
import { Shelf } from '../calm/Shelf';
import { FocusBar } from '../FocusBar';
import { useUnasked } from '../gaps/useUnasked';
import { FocusIcon, GearIcon, HelpIcon, SearchIcon, SyncIcon } from '../Icons';
import { Key } from '../Key';
import { keyLabel, KEYS } from '../keys';
import { barNeeds } from '../panels/narrow';
import { isPage } from '../shell/slots';
import { spaceItems } from '../spaces/spaceItems';
import { Ready } from '../update/Ready';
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
      data-tip={`${name}${id ? ` ${keyLabel(id)}` : ''}${news ? ` · ${news}` : ''}`}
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
            <b>{queue.blank ? '' : n}</b>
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
  const { queue, rows, moves, sheet, news, spaces, updates, calm } = sift;
  const { status } = queue;
  const { text } = sift.look;
  const tight = useBelow(barNeeds(text) + (spaces.many ? 12 * text : 0));
  const rest = useUnasked(sift, calm.focused ? rows.pr : undefined);
  if (calm.focused)
    return (
      <PlacesBar
        steps={sift.reading.steps}
        here={sift.pane.stop && sift.reading.here}
        open={sift.answers.left.map((q) => q.id)}
        rest={rest}
        onClose={moves.leaveFocus}
      />
    );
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
  // A warning is never put away, so the button stands there when something went wrong.
  const wrong = stuck || (later && later.limited);
  const all: (BarItem | false)[] = [
    ...(tight && spaces.many ? [{ name: `Workspace: ${spaces.name}`, run: () => spaces.open(null) }] : []),
    calm.has('focus') && { name: 'Focus mode', id: 'focus', icon: <FocusIcon />, run: moves.startFocus },
    calm.has('keys') && { name: 'Help', id: 'help', icon: <HelpIcon />, run: () => sheet.setPanel('help') },
    calm.has('settings') && {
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
        <Lists sift={sift} />
        {sift.layout.sheet && !tight && <Shelf sift={sift} />}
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
              ? `${by('read')} is reading ${status.reading} ${status.reading === 1 ? 'PR' : 'PRs'}`
              : ''}
        </span>
        <Ready updates={updates} />
        {spaces.many && !tight && (
          <BarMenu name={`Workspace: ${spaces.name}`} className="btn bare space" items={spaceItems(spaces)}>
            <span>{spaces.name}</span>
          </BarMenu>
        )}
        {calm.has('sync') || wrong ? (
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
