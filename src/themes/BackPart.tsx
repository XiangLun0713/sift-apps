import { type DragEvent, useMemo, useRef, useState } from 'react';
import { isEmoji } from '../emoji';
import { Pick, Row, Size, Switch } from '../settingParts';
import { pictureOf } from './Backdrop';
import { ColourField } from './fields';
import { type Backdrop, DRAWINGS, type Look, PENS } from './look';
import { keepPicture } from './pictures';
import { limitOf, type Solved } from './solve';
import { looksNow, setDraft } from './store';

type Kind = 'none' | 'gradient' | 'drawing' | 'emoji' | 'picture';
const KINDS: Record<Kind, string> = {
  none: 'None',
  gradient: 'Gradient',
  drawing: 'Drawing',
  emoji: 'Emoji',
  picture: 'Picture',
};
const kindOf = (back: Backdrop | undefined): Kind => {
  if (!back) return 'none';
  if (!back.art) return 'gradient';
  return 'drawing' in back.art ? 'drawing' : 'emoji' in back.art ? 'emoji' : 'picture';
};
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const emojiIn = (text: string) => [...graphemes.segment(text)].map((s) => s.segment).filter(isEmoji);

function EmojiField({ emoji, onPick }: { emoji: string[]; onPick(emoji: string[]): void }) {
  const [text, setText] = useState(emoji.join(''));
  return (
    <input
      type="text"
      className="field"
      aria-label="Emoji"
      autoComplete="off"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const some = emojiIn(e.target.value);
        if (some.length) onPick(some.slice(0, 3));
      }}
      onBlur={() => setText(emoji.join(''))}
    />
  );
}

function Gradient({ back, onBack }: { back: Backdrop; onBack(back: Backdrop): void }) {
  const { colours, angle } = back.gradient!;
  const set = (next: Partial<NonNullable<Backdrop['gradient']>>) =>
    onBack({ ...back, gradient: { colours, angle, ...next } });
  return (
    <>
      <Row name="Colours of the gradient" wide>
        {colours.map((c, i) => (
          <ColourField
            // eslint-disable-next-line react/no-array-index-key -- the place is all that tells them apart
            key={i}
            name={`Colour ${i + 1} of the gradient`}
            value={c}
            onPick={(hex) => set({ colours: colours.map((x, at) => (at === i ? hex : x)) })}
          />
        ))}
        <button
          type="button"
          className="btn sm"
          onClick={() => set({ colours: colours.length > 2 ? colours.slice(0, 2) : [...colours, colours[0]!] })}
        >
          {colours.length > 2 ? 'Two colours' : 'Add a third'}
        </button>
      </Row>
      <Row name="Direction">
        <Size name="Direction" value={angle} min={0} max={360} step={15} unit="°" onSize={(n) => set({ angle: n })} />
      </Row>
    </>
  );
}

type Props = { look: Look; solved: Solved; tell(m: unknown): void };
/** What stands behind everything. */
export function BackPart({ look, solved: { colours }, tell }: Props) {
  const limit = useMemo(() => limitOf(look), [look]);
  const { back } = look;
  const file = useRef<HTMLInputElement>(null);
  const [near, setNear] = useState(false);
  const [busy, setBusy] = useState(false);
  const kind = kindOf(back);
  const gradient = back?.gradient ?? { colours: [colours.kw, colours.str], angle: 135 };
  const art = back?.art;
  // Something is seen at once. Without this the first press would seem to do nothing.
  const put = (next: Backdrop | undefined) => setDraft({ back: next, shine: next && (look.shine ?? 10) });
  const take = async (chosen: File | undefined) => {
    if (!chosen) return;
    tell('');
    setBusy(true);
    try {
      const used = looksNow().own.flatMap((l) => pictureOf(l) ?? []);
      put({ art: { picture: await keepPicture(chosen, colours.win, used) } });
    } catch (e) {
      tell(e instanceof Error ? e.message : e);
    } finally {
      setBusy(false);
    }
  };
  const pick = (next: Kind) => {
    const under = back?.gradient && { gradient: back.gradient };
    if (next === 'none') put(undefined);
    else if (next === 'gradient') put({ gradient });
    else if (next === 'drawing') put({ ...under, art: { drawing: 'dots', colour: 'kw' } });
    else if (next === 'emoji') put({ ...under, art: { emoji: ['🏮', '🍢', '🎡'] } });
    else file.current?.click();
  };
  const files = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  return (
    <div
      className={`backpart${near ? ' drop' : ''}`}
      onDragOver={(e) => files(e) && setNear(true)}
      onDragLeave={() => setNear(false)}
      onDrop={(e) => {
        setNear(false);
        if (files(e)) void take(e.dataTransfer.files[0]);
      }}
    >
      <Row name="Backdrop" note="Behind the panels. Drop a picture here, or choose one">
        <Pick value={kind} names={KINDS} onPick={pick} />
      </Row>
      <input
        ref={file}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        aria-label="Picture"
        onChange={(e) => {
          void take(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {busy && <p className="mid">Making the picture smaller</p>}
      {art && 'picture' in art && (
        <Row name="Your picture" note="It stays on this Mac, and never goes along when you share the look">
          <button type="button" className="btn sm" onClick={() => file.current?.click()}>
            Choose another
          </button>
        </Row>
      )}
      {art && 'drawing' in art && (
        <>
          <Row name="Drawing">
            <Pick
              value={art.drawing}
              names={DRAWINGS}
              onPick={(drawing) => put({ ...back, art: { ...art, drawing } })}
            />
          </Row>
          <Row name="Colour of the drawing">
            <select
              className="field"
              aria-label="Colour of the drawing"
              value={art.colour}
              onChange={(e) => put({ ...back, art: { ...art, colour: e.target.value as typeof art.colour } })}
            >
              {Object.entries(PENS).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Row>
        </>
      )}
      {art && 'emoji' in art && (
        <Row name="Emoji" note="One to three">
          <EmojiField emoji={art.emoji} onPick={(emoji) => put({ ...back, art: { emoji } })} />
        </Row>
      )}
      {art && !('picture' in art) && (
        <Row name="On a gradient">
          <Switch name="On a gradient" on={!!back?.gradient} onChange={(on) => put(on ? { art, gradient } : { art })} />
        </Row>
      )}
      {back?.gradient && <Gradient back={back} onBack={put} />}
      {back && (
        <Row
          name="Shines through"
          note={
            limit
              ? `Up to ${limit} % with these colours, or text could not be read. Code keeps at least 94 % of its ground`
              : 'With these colours nothing can shine through, or text could not be read'
          }
        >
          <Size
            name="Shines through"
            value={Math.min(look.shine ?? 0, limit)}
            min={0}
            max={limit}
            step={1}
            unit="%"
            onSize={(shine) => setDraft({ shine })}
          />
        </Row>
      )}
    </div>
  );
}
