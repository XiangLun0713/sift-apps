import { useEffect, useRef, useState } from 'react';
import { idOf, type Item } from './item';
import { aboutKind } from './kinds';
import { Differs, Look } from './Look';
import { Icon } from './MarketPage';
import { shelfOf, standing } from './store';
import type { MarketState } from './useMarket';
import { OwnersWords } from './Words';

const WHERE = {
  plugins: 'It is off. Turn it on in Plugins',
  layouts: 'Choose it in Layout',
  themes: 'Choose it in Appearance',
  moving: 'Choose it in Appearance',
  pets: 'Choose it in Pet',
  workspaces: 'Choose it in Workspaces',
};

/** Adds it, under another name when you have one with this name already. */
function Adding({ item, own }: { item: Item; own: MarketState }) {
  const free = own.nameFor(item);
  const [typed, setTyped] = useState<string | null>(null);
  const { one, longestName } = aboutKind(item.kind);
  const name = typed ?? free;
  const isFree = !shelfOf(item.kind)?.taken.some((t) => t.toLowerCase() === name.trim().toLowerCase());
  const asks = free !== item.name || typed !== null;
  return (
    <form
      className="madd"
      onSubmit={(e) => {
        e.preventDefault();
        void own.add(item, name);
      }}
    >
      {asks && (
        <label>
          <span className="mid">
            You already have a {one} called “{item.name}”, and it stays. Add this one as
          </span>
          <input
            type="text"
            className="field"
            maxLength={longestName}
            spellCheck={false}
            autoComplete="off"
            value={name}
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
      )}
      <button type="submit" className="btn main" disabled={own.busy !== null || !name.trim() || !isFree}>
        {own.busy === idOf(item) ? 'Adding' : 'Add'}
      </button>
    </form>
  );
}

/** One you changed asks first, because the marketplace has only what its owner sent in. */
function Removing({ item, own, changed }: { item: Item; own: MarketState; changed: boolean }) {
  const [asks, setAsks] = useState(false);
  const remove = () => void own.remove(item);
  return (
    <>
      <button
        type="button"
        className="btn sm"
        aria-expanded={changed ? asks : undefined}
        disabled={own.busy !== null}
        onClick={changed ? () => setAsks(!asks) : remove}
      >
        Remove
      </button>
      {changed && asks && (
        <div className="msure">
          <span className="mid">You changed yours. The marketplace has only the one without your changes.</span>
          <button type="button" className="btn sm" disabled={own.busy !== null} onClick={remove}>
            Remove it with my changes
          </button>
        </div>
      )}
    </>
  );
}

function Yours({ item, own }: { item: Item; own: MarketState }) {
  const now = standing(item);
  if (!now) return <Adding item={item} own={own} />;
  if (!now.newer)
    return (
      <div className="madd">
        <span className="mid">You have it{now.mine.name === item.name ? '' : ` as ${now.mine.name}`}.</span>
        <button type="button" className="btn sm" onClick={() => shelfOf(item.kind)?.go()}>
          {WHERE[item.kind]}
        </button>
        <Removing item={item} own={own} changed={now.changed} />
      </div>
    );
  return (
    <section aria-label="Newer version">
      <h2>What differs from yours</h2>
      <Differs item={item} mine={now.mine.text} />
      <div className="madd">
        {now.changed && <span className="mid">You changed yours, so it stays as a copy.</span>}
        <button type="button" className="btn main" disabled={own.busy !== null} onClick={() => void own.renew(item)}>
          Take the newer one
        </button>
        <Removing item={item} own={own} changed={now.changed} />
      </div>
    </section>
  );
}

/** One item: who made it, what they say about it, and all that is in it. */
export function ItemPage({ own }: { own: MarketState }) {
  const { picked } = own;
  const id = picked && idOf(picked);
  const now = picked && standing(picked);
  const how = now ? (now.newer ? 'newer' : 'added') : 'new';
  const head = useRef<HTMLHeadingElement>(null);
  const was = useRef({ id, how });
  // The button you pressed is gone then, so the cursor goes to the name.
  useEffect(() => {
    if (was.current.id === id && was.current.how !== how && document.activeElement === document.body)
      head.current?.focus();
    was.current = { id, how };
  }, [id, how]);
  if (!picked) return <p className="mid mnone">Press one to read about it.</p>;
  return (
    <article className="mitem" key={id}>
      <header>
        <Icon icon={picked.icon} />
        <div>
          <h1 ref={head} tabIndex={-1}>
            {picked.name}
          </h1>
          <p>{picked.line}</p>
          <p className="mid">
            A {aboutKind(picked.kind).one} by {picked.owner}
          </p>
        </div>
      </header>
      <Yours item={picked} own={own} />
      <section className="mwords" aria-label="About it">
        <OwnersWords text={picked.about} />
        <p className="mid">Written by its owner, not by Sift.</p>
      </section>
      <Look item={picked} />
    </article>
  );
}
