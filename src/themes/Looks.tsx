import { useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { Newer, ToMarket } from '../market/open';
import { useOrigin } from '../market/store';
import { Copy } from '../own/Copy';
import { Row } from '../settingParts';
import { Moving } from '../worlds/Moving';
import { movingOf, useMine } from '../worlds/store';
import { isBuilt, OWN } from './built';
import { fromCodes, hasPicture, LONGEST_CODE, START, toCode, toCodes } from './code';
import { type Look, MOST, plainLook, type Saved, setOf } from './look';
import { LookPic } from './LookPic';
import { Maker } from './Maker';
import { removeTheme } from './sets';
import {
  addSet,
  allLooks,
  backToOwn,
  chooseLook,
  draftNow,
  isFull,
  lookNow,
  looksNow,
  setLooks,
  startDraft,
  useLooks,
  wholeOf,
} from './store';
import type { Theme } from './theme';
import './themes.css';

const From = ({ look }: { look: Saved }) => {
  const came = useOrigin('themes', setOf(look));
  const from = isBuilt(look.id) ? 'Comes with Sift' : came ? 'From the marketplace' : 'Your own';
  return (
    <span className="mid">
      {from}
      {movingOf(look) && ', can move'}
    </span>
  );
};

const Tiles = ({ theme, chosen }: { theme: Theme; chosen: string }) => (
  <div className="tiles">
    {allLooks()
      .filter((l) => l.for === theme)
      .map((l) => (
        <button
          type="button"
          key={l.id}
          aria-pressed={l.id === chosen}
          data-now={l.id === lookNow().id || undefined}
          onClick={() => chooseLook(l)}
        >
          <LookPic look={l} />
          <b className="own">{l.name}</b>
          <From look={l} />
        </button>
      ))}
  </div>
);

function FromCode({ onAdd }: { onAdd(looks: Look[]): void }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  const came = fromCodes(text);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (came) onAdd(came);
      }}
    >
      <div className="ask1">
        <input
          ref={box}
          type="text"
          className="field mono"
          aria-label="Code of a look"
          placeholder={START}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {came && (
        <div className="came">
          <LookPic look={came[0]!} />
          <div>
            <b>{came[0]!.name}</b>
            <p className="mid">
              {came[1] ? 'A light and a dark look' : `A ${came[0]!.for} look`}. It is not used until you choose it.
            </p>
          </div>
          <button type="submit" className="btn sm">
            Add
          </button>
        </div>
      )}
      <output className="mid">
        {text.trim() && !came ? `That is not the code of a look. Copy all of it, from “${START}” to the end.` : ''}
      </output>
    </form>
  );
}

type Props = { sift: Sift; tell(m: unknown): void };
/** The looks for a light and for a dark Sift, and what you can do with the one you see. */
export function Looks({ sift, tell }: Props) {
  useLooks();
  useMine();
  const [adding, setAdding] = useState(false);
  const here = useRef<HTMLDivElement>(null);
  const draft = draftNow();
  const making = !!draft;
  const was = useRef(making);
  useEffect(() => {
    // What was pressed is gone, so the cursor goes to the look you use.
    if (was.current && !making) here.current?.querySelector<HTMLElement>('[data-now]')?.focus();
    was.current = making;
  }, [making]);
  if (draft) return <Maker sift={sift} draft={draft} tell={tell} />;
  const { light, dark } = looksNow();
  const now = lookNow();
  const own = !isBuilt(now.id);
  const { say, suggest } = sift.notices;
  /** Runs it, and offers the way back. */
  const undoable = (said: string, run: () => void) => {
    const before = looksNow();
    tell('');
    try {
      run();
      suggest(said, { name: 'Undo', run: () => setLooks(before) });
    } catch (e) {
      tell(e instanceof Error ? e.message : e);
    }
  };
  const remove = async () => {
    tell('');
    try {
      const { undo } = await removeTheme({ id: setOf(now), name: now.name });
      const back = () => void undo().then(() => say(`${now.name} is back`), tell);
      suggest(`Removed ${now.name}${whole[1] ? ', light and dark' : ''}`, { name: 'Undo', run: back });
    } catch (e) {
      tell(e instanceof Error ? e.message : e);
    }
  };
  const whole = own ? wholeOf(now).map(plainLook) : [plainLook(now)];
  const code = toCodes(whole);
  const stays = whole.some(hasPicture) ? 'picture' : movingOf(now) ? 'animation' : '';
  return (
    <div className="lays looks" ref={here}>
      <Row name="Light look" wide>
        <Tiles theme="light" chosen={light} />
      </Row>
      <Row name="Dark look" wide>
        <Tiles theme="dark" chosen={dark} />
      </Row>
      <div className="also">
        <b className="own">{now.name}</b>
        <button type="button" className="btn sm" disabled={isFull()} onClick={() => startDraft(now, false)}>
          Make your own
        </button>
        {own && (
          <>
            <button type="button" className="btn sm" onClick={() => startDraft(now, true)}>
              Change
            </button>
            <button type="button" className="btn sm" onClick={() => void remove()}>
              Remove
            </button>
          </>
        )}
        {whole.every((l) => toCode(l).length <= LONGEST_CODE) && (
          <Copy text={code} say={(m) => tell(stays ? `${m} The ${stays} does not go along.` : m)}>
            Copy its code
          </Copy>
        )}
        <button type="button" className="btn sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          Add one from a code
        </button>
        {(light !== OWN.light.id || dark !== OWN.dark.id) && (
          <button type="button" className="btn sm" onClick={() => undoable("Back to Sift's own look", backToOwn)}>
            Back to Sift's own
          </button>
        )}
        <ToMarket sift={sift} kind="themes" />
      </div>
      {isFull() && <p className="mid">{MOST} looks of your own is the most. Remove one to make another.</p>}
      {adding && (
        <FromCode
          onAdd={(looks) =>
            undoable(`Added ${looks[0]!.name}`, () => {
              addSet(looks);
              setAdding(false);
            })
          }
        />
      )}
      <Moving look={now} />
      {own && <Newer sift={sift} kind="themes" id={setOf(now)} />}
    </div>
  );
}
