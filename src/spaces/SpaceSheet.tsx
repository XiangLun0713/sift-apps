import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { spaceNow } from '../market/moved';
import { Newer, ToMarket } from '../market/open';
import { useOrigin } from '../market/store';
import { Copy } from '../own/Copy';
import { FromCode, Name } from '../panels/OwnLayouts';
import { Sheet } from '../Sheet';
import { fromCode, LONGEST_CODE, START, toCode, words } from './code';
import { MOST, type Space, USUAL } from './kept';
import { PART_IDS, type PartId, PARTS } from './parts';
import { SpaceHolds } from './SpaceHolds';

type Open = 'save' | 'rename' | 'code' | 'share';

const read = (text: string) => {
  const space = fromCode(text);
  return space && spaceNow(space);
};

/** Which parts a new one holds. All of them, until you leave some out. */
function Parts({ holds, onHolds }: { holds: PartId[]; onHolds(next: PartId[]): void }) {
  return (
    <fieldset className="holdsets">
      <legend className="mid">What it holds. A part you leave out follows Usual.</legend>
      {PART_IDS.map((id) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={holds.includes(id)}
            onChange={(e) => onHolds(e.target.checked ? [...holds, id] : holds.filter((p) => p !== id))}
          />
          <span>
            {PARTS[id].name} <small className="mid">{PARTS[id].about}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Line({ sift, space }: { sift: Sift; space: Space }) {
  const { spaces } = sift;
  const from = useOrigin('workspaces', space.id);
  const left = PART_IDS.filter((p) => !space.holds.includes(p)).map((p) => PARTS[p].name);
  return (
    <button type="button" aria-pressed={spaces.at === space.id} onClick={() => spaces.pick(space.id)}>
      <b className="own">{space.name}</b>
      <span className="mid">{words(spaces.sharedOf(space.id)).join(' · ')}</span>
      {left.length > 0 && <span className="mid">As in Usual: {left.join(', ')}</span>}
      {from && <span className="mid">From the marketplace</span>}
    </button>
  );
}

/** Your workspaces: to go to one, to keep what you have now as one, and to give one away. */
export function SpaceSheet({ sift, onClose }: { sift: Sift; onClose(): void }) {
  const { spaces } = sift;
  const { at, name, all, many, hasRoom, removed } = spaces;
  const [open, setOpen] = useState<Open | null>(spaces.start);
  const [said, setSaid] = useState('');
  const [holds, setHolds] = useState<PartId[]>(PART_IDS);
  const list = useRef<HTMLDivElement>(null);
  // What was pressed may be gone, so the cursor goes to the one you are in, once it is drawn.
  const [moved, setMoved] = useState(spaces.start ? 0 : 1);
  useEffect(() => {
    if (moved) list.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
  }, [moved]);
  const show = (next: Open | null, words = '') => {
    setOpen(next);
    setSaid(words);
  };
  const done = (words = '') => {
    show(null, words);
    setMoved((n) => n + 1);
  };
  const press = (e: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const lines = [...(list.current?.querySelectorAll('button') ?? [])];
    const now = lines.indexOf(document.activeElement as HTMLButtonElement);
    if (by && now >= 0) {
      e.preventDefault();
      lines[(now + by + lines.length) % lines.length]?.focus();
    } else if (e.key === 'Escape' && open) {
      // Esc closes one thing at a time.
      e.preventDefault();
      done();
    }
  };
  const ask = (what: Open, label: string) => (
    <button
      type="button"
      className="btn sm"
      aria-expanded={open === what}
      disabled={(what === 'save' || what === 'code') && !hasRoom}
      onClick={() => show(open === what ? null : what)}
    >
      {label}
    </button>
  );
  const code = toCode(spaces.sharedOf(at));
  return (
    <Sheet name="Workspaces" className="ask lays spaces" onClose={onClose} onKeyDown={press}>
      <h3>Workspaces</h3>
      <p className="mid">
        A workspace is a name for the way you work: the layout, the plugins, the sync times, the density, the looks and
        the pet. What you change is kept in the one you are in. Sift never goes to another one by itself.
      </p>
      <div className="spacelist" ref={list}>
        {all.map((space) => (
          <Line key={space.id} sift={sift} space={space} />
        ))}
      </div>
      <div className="also">
        <b className="own">{name}</b>
        {ask('save', many ? 'Save as a new one' : 'Save as a workspace')}
        {at !== USUAL && ask('rename', 'Rename')}
        {at !== USUAL && (
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              spaces.remove();
              done(`${name} is removed. You are in Usual.`);
            }}
          >
            Remove
          </button>
        )}
        {code.length <= LONGEST_CODE ? (
          <Copy text={code} say={(m) => show('share', m)}>
            Copy its code
          </Copy>
        ) : (
          <span className="mid">It holds too much to share</span>
        )}
        {ask('code', 'Add one from a code')}
        {removed && hasRoom && (
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              void spaces.bringBack().then(() => done());
            }}
          >
            Put {removed.name} back
          </button>
        )}
      </div>
      {!hasRoom && <p className="mid">You have {MOST} workspaces, and that is the most.</p>}
      {open === 'save' && (
        <Name
          key="save"
          label="Name of the workspace"
          start={at === USUAL ? 'My workspace' : `${name} copy`}
          onSave={(to) => {
            if (!holds.length) return setSaid('Leave at least one part in it');
            spaces.save(to, holds);
            setHolds(PART_IDS);
            done();
          }}
        >
          <Parts holds={holds} onHolds={setHolds} />
        </Name>
      )}
      {open === 'rename' && (
        <Name
          key="rename"
          label="Name of the workspace"
          start={name}
          onSave={(to) => {
            spaces.rename(to);
            done();
          }}
        />
      )}
      {open === 'share' && (
        <div className="ask1">
          <input
            type="text"
            className="field mono"
            aria-label="Code of this workspace"
            readOnly
            value={code}
            onFocus={(e) => e.target.select()}
          />
        </div>
      )}
      {open === 'code' && (
        <FromCode
          one="workspace"
          start={START}
          read={read}
          look={(space) => <SpaceHolds space={space} />}
          onAdd={(space) => {
            spaces.add(space).then(
              () => done(`${space.name} is added. Press it to go there.`),
              (e) => setSaid(e instanceof Error ? e.message : String(e)),
            );
          }}
        />
      )}
      <output className="mid">{said}</output>
      {at !== USUAL && <Newer sift={sift} kind="workspaces" id={at} />}
      <div className="also">
        <ToMarket sift={sift} kind="workspaces" />
        {open === 'code' && <ToMarket sift={sift} kind="plugins" />}
      </div>
    </Sheet>
  );
}
