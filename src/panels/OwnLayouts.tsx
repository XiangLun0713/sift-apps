import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { layoutNow, MOVED } from '../market/moved';
import { Copy } from '../own/Copy';
import { fromCode, LONGEST_CODE, START, toCode } from './code';
import { fromLine, LONGEST_NAME, type Shared } from './layouts';
import { Mini } from './Mini';
import { hasPanel, type LayoutState } from './useLayout';

type Open = 'save' | 'rename' | 'code' | 'share';

const read = (text: string) => {
  const layout = fromCode(text);
  return layout && layoutNow(layout);
};

type NameProps = { label?: string; start: string; onSave(name: string): void; children?: ReactNode };
/** A box for a name, with all of it picked. What stands below it is part of the question. */
export function Name({ label = 'Name of the layout', start, onSave, children }: NameProps) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.select(), []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSave(text);
      }}
    >
      <div className="ask1">
        <input
          ref={box}
          type="text"
          className="field"
          aria-label={label}
          maxLength={LONGEST_NAME}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn sm" disabled={!text.trim()}>
          Save
        </button>
      </div>
      {children}
    </form>
  );
}

/** What a layout from someone else holds. */
export function Holds({ layout }: { layout: Shared }) {
  const l = fromLine(layout.line)!;
  const called = (ids: string[]) => ids.map((id) => layout.names[id]).join(', ');
  const needs = Object.keys(layout.names).filter((id) => !hasPanel(id));
  const toGet = needs.filter((id) => MOVED.includes(layout.names[id]!));
  const hides = l.hidden.filter((id) => hasPanel(id));
  return (
    <>
      <Mini layout={l} />
      <div>
        <b>{layout.name}</b>
        {needs.length > 0 && <p className="mid">Needs {called(needs)}. The place stays free until you have it.</p>}
        {toGet.length > 0 && <p className="mid">The marketplace has {called(toGet)}</p>}
        {hides.length > 0 && <p className="mid">Hides {called(hides)}</p>}
      </div>
    </>
  );
}

type CodeProps<T> = {
  /** What it is the code of. */
  one: string;
  start: string;
  read(text: string): T | null;
  /** What a pasted code holds. You see it before it is yours. */
  look(came: T): ReactNode;
  onAdd(came: T): void;
};
export function FromCode<T>({ one, start, read, look, onAdd }: CodeProps<T>) {
  const [text, setText] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  const came = useMemo(() => read(text), [read, text]);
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
          aria-label={`Code of a ${one}`}
          placeholder={start}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {came && (
        <div className="came">
          {look(came)}
          <button type="submit" className="btn sm">
            Add
          </button>
        </div>
      )}
      <output className="mid">
        {text.trim() && !came ? `That is not the code of a ${one}. Copy all of it, from “${start}” to the end.` : ''}
      </output>
    </form>
  );
}

/** Keeps the layout you are in under a name, gives it away as a code, and takes one in. */
export function OwnLayouts({ layout, toChosen }: { layout: LayoutState; toChosen(): void }) {
  const [open, setOpen] = useState<Open | null>(null);
  const [said, setSaid] = useState('');
  const { own, title, removed } = layout;
  const code = toCode(layout.shared);
  // What was pressed may be gone, so the cursor goes to the layout you are in, once it is drawn.
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    if (moved) toChosen();
  }, [moved, toChosen]);
  const show = (next: Open | null) => {
    setOpen(next);
    setSaid('');
  };
  const done = (run?: () => void) => {
    run?.();
    show(null);
    setMoved((n) => n + 1);
  };
  const esc = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !open) return;
    // Esc closes one thing at a time.
    e.preventDefault();
    done();
  };
  const ask = (what: Open, name: string) => (
    <button
      type="button"
      className="btn sm"
      aria-expanded={open === what}
      onClick={() => show(open === what ? null : what)}
    >
      {name}
    </button>
  );
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- it only listens to the keys of what is in it
    <div onKeyDown={esc}>
      <div className="also">
        <b className="own">{title}</b>
        {ask('save', own ? 'Make a copy' : 'Save as a new one')}
        {own && ask('rename', 'Rename')}
        {own && (
          <button type="button" className="btn sm" onClick={() => done(() => layout.remove())}>
            Remove
          </button>
        )}
        {code.length <= LONGEST_CODE ? (
          <Copy
            text={code}
            say={(m) => {
              setOpen('share');
              setSaid(m);
            }}
          >
            Copy its code
          </Copy>
        ) : (
          <span className="mid">It has too many panels to share</span>
        )}
        {ask('code', 'Add one from a code')}
        {removed && (
          <button type="button" className="btn sm" onClick={() => done(layout.bringBack)}>
            Put {removed.name} back
          </button>
        )}
      </div>
      {open === 'save' && (
        <Name
          key="save"
          start={own ? `${title} copy` : `My ${title}`}
          onSave={(name) => done(() => layout.saveAs(name))}
        />
      )}
      {open === 'rename' && <Name key="rename" start={title} onSave={(name) => done(() => layout.rename(name))} />}
      {open === 'share' && (
        <div className="ask1">
          <input
            type="text"
            className="field mono"
            aria-label="Code of this layout"
            readOnly
            value={code}
            onFocus={(e) => e.target.select()}
          />
        </div>
      )}
      {open === 'code' && (
        <FromCode
          one="layout"
          start={START}
          read={read}
          look={(l) => <Holds layout={l} />}
          onAdd={(l) => done(() => layout.add(l))}
        />
      )}
      <output className="mid">{said}</output>
    </div>
  );
}
