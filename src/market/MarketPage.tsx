import { Pick, Row, Switch } from '../settingParts';
import { Waits } from '../Waits';
import { idOf, type Item } from './item';
import { KINDS, oneOf } from './kinds';
import { setView, standing } from './store';
import type { MarketState } from './useMarket';
import type { SendState } from './useSend';

/** A drawing is only ever a picture, so nothing in it can run. */
export const Icon = ({ icon }: Pick<Item, 'icon'>) =>
  'svg' in icon ? (
    <img className="micon" alt="" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(icon.svg)}`} />
  ) : (
    <span className="micon" aria-hidden="true">
      {icon.emoji}
    </span>
  );

function Line({ item, own }: { item: Item; own: MarketState }) {
  const now = standing(item);
  const id = idOf(item);
  const taken = own.nameFor(item) !== item.name;
  return (
    <li data-item={id}>
      <button
        type="button"
        className="what"
        aria-pressed={own.picked ? idOf(own.picked) === id : false}
        onClick={() => own.pick(item)}
      >
        <Icon icon={item.icon} />
        <span>
          <b>{item.name}</b> <small className="kind">{oneOf(item)}</small>
          <small className="mid">{item.line}</small>
          <small className="mid">By {item.owner}</small>
        </span>
      </button>
      {now && !now.newer ? (
        <small className="mid">Installed</small>
      ) : (
        <button
          type="button"
          className="btn sm"
          aria-label={now ? `See what differs in ${item.name}` : `Add ${item.name}`}
          disabled={own.busy !== null}
          // One whose name you have already needs another first, and its page asks for that.
          onClick={() => (now || taken ? own.pick(item) : void own.add(item, item.name))}
        >
          {own.busy === id ? 'Adding' : now ? 'Newer' : 'Add'}
        </button>
      )}
    </li>
  );
}

const when = (at: number) =>
  new Date(at * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' });
/** How old what you see is, and what went wrong. */
function state({ asking, at, problem, unread }: MarketState): string {
  if (asking || (at === null && !problem)) return 'Asking GitHub';
  if (at === null) return `GitHub did not answer, and nothing was kept from before. ${problem}`;
  const left = unread ? ` ${unread} more cannot be shown in this version of Sift.` : '';
  return problem ? `GitHub did not answer. This was read on ${when(at)}.${left}` : `Read from GitHub just now.${left}`;
}

/** Off until you turn it on, and last on the page, because most people come to look. */
function Sending({ own, sending }: { own: MarketState; sending: SendState }) {
  const { locked, on } = sending;
  return (
    <section className="mown" aria-label="Your own">
      <Row
        name="Let me send in my own"
        note={
          locked
            ? 'Your company turned this off for this Mac'
            : 'What you send in is public, with your GitHub name. You see all of it first'
        }
      >
        <Switch name="Let me send in my own" on={on} disabled={locked} onChange={sending.turnOn} />
      </Row>
      {on && (
        <button type="button" className="btn sm" aria-pressed={sending.open} onClick={own.toSend}>
          Send in your own
        </button>
      )}
    </section>
  );
}

/** What others made, to look at and to add. */
export function MarketPage({ own, sending }: { own: MarketState; sending: SendState }) {
  const { asking, at, shown, items, kind, words } = own;
  // What you saw before stays while GitHub is asked again.
  const ready = at !== null;
  return (
    <div className="market">
      <h1>Marketplace</h1>
      <p className="mid">
        Plugins, layouts, themes, pets and workspaces that others made. A maintainer of Sift let each of them in.
        Nothing you add is turned on or chosen until you do that.
      </p>
      <Pick
        value={kind}
        names={{ all: 'All', ...Object.fromEntries(Object.entries(KINDS).map(([id, k]) => [id, k.name])) } as never}
        onPick={(v) => setView({ kind: v })}
      />
      <input
        type="search"
        className="field"
        aria-label="Search the marketplace"
        placeholder="Name, words or owner"
        spellCheck={false}
        autoComplete="off"
        value={words}
        onChange={(e) => setView({ words: e.target.value })}
      />
      <output className="mid mstate">
        {state(own)}{' '}
        {!asking && (
          <button type="button" className="lnk" onClick={own.ask}>
            Ask again
          </button>
        )}
      </output>
      {asking && !ready && <Waits says="Asking GitHub for the marketplace" shape="rows" rows={5} />}
      {ready && (
        <ul className="mitems" aria-label="In the marketplace">
          {shown.map((i) => (
            <Line key={idOf(i)} item={i} own={own} />
          ))}
        </ul>
      )}
      {ready && !shown.length && (
        <p className="mid">{items.length ? 'Nothing in the marketplace fits this.' : 'The marketplace is empty.'}</p>
      )}
      <Sending own={own} sending={sending} />
    </div>
  );
}
