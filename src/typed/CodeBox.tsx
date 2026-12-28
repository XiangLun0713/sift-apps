import {
  type ChangeEvent,
  type KeyboardEvent,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { upTo } from '../keyed';
import type { Ask } from './ask';
import type { Offer } from './checker';
import { indent, newLine, outdent } from './edit';
import { makeHistory, type State } from './history';
import { Colours } from './Layers';
import { offerId, Offers } from './Offers';
import { spotOf } from './place';
import type { Fault } from './rules';
import { useOffers } from './useOffers';
import { useTips } from './useTips';
import './typed.css';

export type Box = {
  now(): State;
  /** Changes the text as one step that ⌘Z takes back. */
  put(next: State): void;
  /** Goes to a place in the text. */
  go(from: number, to: number): void;
};
type Props = {
  ref: Ref<Box>;
  label: string;
  describedBy: string;
  value: string;
  onText(text: string): void;
  /** What is wrong in the text as it is now. */
  faults: Fault[];
  /** Null while the type checker is not there. */
  ask: Ask | null;
};

/** Stands beside a place in the text, inside the box where there is room. */
function lay(card: HTMLElement, box: HTMLElement, spot: ReturnType<typeof spotOf>) {
  const all = box.getBoundingClientRect();
  const below = spot.bottom - all.top;
  const fits = below + card.offsetHeight <= all.height || spot.top - all.top < card.offsetHeight;
  card.style.top = `${fits ? below : spot.top - all.top - card.offsetHeight}px`;
  card.style.left = `${Math.max(0, Math.min(spot.left - all.left, all.width - card.offsetWidth))}px`;
}

/** A text box for the code of a plugin. It is a plain one, with the same text in colour under it. */
export function CodeBox({ ref, label, describedBy, value, onText, faults, ask }: Props) {
  const id = useId();
  const [box, area, layer, card] = [
    useRef<HTMLDivElement>(null),
    useRef<HTMLTextAreaElement>(null),
    useRef<HTMLPreElement>(null),
    useRef<HTMLDivElement>(null),
  ];
  const now = useRef<State>({ text: value, from: 0, to: 0 });
  const [history, setHistory] = useState(() => makeHistory(now.current));
  /** Where the cursor goes once the text is there. */
  const goes = useRef<Pick<State, 'from' | 'to'> | null>(null);
  /** After Esc, the next Tab leaves the box. */
  const leaving = useRef(false);
  /** Whether this box is still on the page. Another plugin has a box of its own. */
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const offers = useOffers(ask, now);
  const tips = useTips(ask, now, layer);
  const { open } = offers;
  const offer = open?.offers[open.at];

  const show = (next: State) => {
    now.current = next;
    goes.current = next;
    onText(next.text);
    offers.close();
    tips.hide();
    tips.moved();
  };
  const put = (next: State) => {
    if (next.text !== now.current.text) history.add(next, now.current, false);
    show(next);
  };
  /** The cursor can move without a word to anyone, so it is looked up before it counts. */
  const look = () => {
    const e = area.current;
    if (e?.value !== now.current.text) return;
    const { selectionStart: from, selectionEnd: to } = e;
    if (from === now.current.from && to === now.current.to) return;
    now.current = { text: e.value, from, to };
    offers.close();
    tips.moved();
  };
  useImperativeHandle(ref, () => ({
    now: () => {
      look();
      return now.current;
    },
    put,
    go: (from, to) => {
      area.current?.focus({ preventScroll: true });
      show({ ...now.current, from, to });
      reveal();
    },
  }));
  /** The browser follows the cursor only while someone types. */
  const reveal = () => {
    const [e, l] = [box.current?.firstElementChild, layer.current];
    const { current: want } = goes;
    if (!e || !l || !want) return;
    goes.current = null;
    area.current?.setSelectionRange(want.from, want.to);
    if (document.activeElement !== area.current) return;
    const [spot, all] = [spotOf(l, now.current.text, want.to), e.getBoundingClientRect()];
    if (spot.bottom > all.bottom) e.scrollTop += spot.bottom - all.bottom + spot.bottom - spot.top;
    if (spot.top < all.top) e.scrollTop -= all.top - spot.top + spot.bottom - spot.top;
    if (spot.left > all.right || spot.left < all.left) e.scrollLeft += spot.left - all.left - all.width / 2;
  };
  useLayoutEffect(reveal);
  useLayoutEffect(() => {
    if (value === now.current.text) return;
    // Not written here: the first text has come from the folder.
    now.current = { text: value, from: 0, to: 0 };
    setHistory(makeHistory(now.current));
  }, [value]);
  const place = offer?.from ?? tips.under?.from;
  useLayoutEffect(() => {
    if (card.current && box.current && layer.current && place !== undefined)
      lay(card.current, box.current, spotOf(layer.current, now.current.text, place));
  });
  const step = (to: State | null) => to && show(to);
  // The menu "Edit" of macOS asks the text box itself, which does not know the steps.
  const latest = useRef({ step, look });
  latest.current = { step, look };
  useEffect(() => {
    const e = area.current;
    const before = (b: InputEvent) => {
      if (b.inputType !== 'historyUndo' && b.inputType !== 'historyRedo') return;
      b.preventDefault();
      latest.current.step(b.inputType === 'historyUndo' ? history.undo() : history.redo());
    };
    const moved = () => {
      if (document.activeElement === e) latest.current.look();
    };
    e?.addEventListener('beforeinput', before);
    document.addEventListener('selectionchange', moved);
    return () => {
      e?.removeEventListener('beforeinput', before);
      document.removeEventListener('selectionchange', moved);
    };
  }, [area, history]);

  const typed = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const { value: text, selectionStart: from, selectionEnd: to } = e.target;
    const { inputType = '', data = null } = e.nativeEvent as InputEvent;
    const letter = inputType === 'insertCompositionText' || (inputType === 'insertText' && /^\S$/.test(data ?? ''));
    history.add({ text, from, to }, now.current, letter);
    now.current = { text, from, to };
    onText(text);
    tips.hide();
    tips.moved();
    offers.narrow();
    if (/^[\w$.'"`]$/.test(data ?? '') || (open && inputType.startsWith('delete'))) void offers.look(false);
    else offers.close();
  };
  const take = (o: Offer) => {
    const { text } = now.current;
    const at = o.from + o.put.length;
    put({ text: text.slice(0, o.from) + o.put + text.slice(o.to), from: at, to: at });
  };
  /** What a key does here. False leaves it to the browser and to the rest of Sift. */
  const press = (e: KeyboardEvent): boolean => {
    look();
    const { key, metaKey, ctrlKey, altKey, shiftKey } = e;
    if (metaKey && key.toLowerCase() === 'z') {
      step(shiftKey ? history.redo() : history.undo());
      return true;
    }
    if ((ctrlKey && e.code === 'Space') || (altKey && key === 'Escape')) {
      void offers.look(true);
      return true;
    }
    if (metaKey || ctrlKey || altKey) return false;
    if (open && offer) {
      if (key === 'ArrowDown' || key === 'ArrowUp') offers.step(key === 'ArrowDown' ? 1 : -1);
      else if (key === 'Enter' || key === 'Tab') take(offer);
      else if (key === 'Escape') offers.close();
      else return false;
      return true;
    }
    if (key === 'Escape') {
      if (tips.under) tips.hide();
      else if (leaving.current) return false;
      else leaving.current = true;
      return true;
    }
    if (key === 'Tab') {
      if (leaving.current) return false;
      put((shiftKey ? outdent : indent)(now.current));
      return true;
    }
    if (key !== 'Shift') leaving.current = false;
    if (key !== 'Enter' || shiftKey) return false;
    put(newLine(now.current));
    return true;
  };
  /** Leaving the box puts the code in order. An answer that comes after you went on writing is dropped. */
  const tidy = async () => {
    offers.close();
    tips.hide();
    leaving.current = false;
    look();
    const { text, from, to } = now.current;
    const said = await ask?.('format', text, from, to).catch(() => null);
    if (!here.current) return;
    if (said && said.source !== text && now.current.text === text && document.activeElement !== area.current)
      put({ text: said.source, from: said.from, to: said.to });
  };
  const wrong = tips.under && faults.filter((f) => f.from <= tips.under!.from && tips.under!.to <= f.to);
  return (
    <div ref={box} className="typed">
      <div
        className="tscroll"
        onScroll={() => {
          offers.close();
          tips.hide();
        }}
      >
        <pre className="tlines" aria-hidden="true">
          {upTo(value.split('\n').length)
            .map((i) => i + 1)
            .join('\n')}
        </pre>
        <div className="ttext">
          <pre ref={layer} aria-hidden="true">
            <Colours text={value} faults={faults} />
          </pre>
          <textarea
            ref={area}
            aria-label={label}
            aria-describedby={describedBy}
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-controls={open ? id : undefined}
            aria-activedescendant={open ? offerId(id, open.at) : undefined}
            aria-invalid={faults.length > 0}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            value={value}
            onChange={typed}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || !press(e)) return;
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerMove={(e) => tips.point(e.clientX, e.clientY)}
            onPointerLeave={tips.hide}
            onBlur={() => void tidy()}
          />
        </div>
      </div>
      {open && (
        <div ref={card} className="tcard">
          <Offers id={id} offers={open.offers} at={open.at} onTake={take} />
        </div>
      )}
      {!open && tips.under && (
        <div ref={card} className="tcard ttip">
          {wrong?.map((f) => (
            <p key={f.text} className="wrong">
              {f.text}
            </p>
          ))}
          <code>{tips.under.type}</code>
          {tips.under.about && <p>{tips.under.about}</p>}
        </div>
      )}
      <p className="tcursor mid">
        <code>{tips.cursor?.type}</code> {tips.cursor?.about}
      </p>
    </div>
  );
}
