import { type KeyboardEvent, useEffect, useMemo, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { Pick, Row, Size } from '../settingParts';
import { WORDS } from '../tokens/own';
import { AllColours } from './AllColours';
import { BackPart } from './BackPart';
import { ColourField } from './fields';
import { CORNER, FONTS, type Fonts, LONGEST_NAME, type Look, ROOM } from './look';
import { solve } from './solve';
import { type Draft, dropDraft, looksNow, nameDraft, resume, saveDraft, setDraft, setLooks } from './store';

const USUAL = { text: 'system', claude: 'newyork', code: 'sf' } as const;
/** One size for all three: a key has half of it, and a pop-up half as much again. */
const corners = (n: number): Look['corners'] => [Math.round(n / 2), n, Math.min(CORNER.most, Math.round(n * 1.5))];

type Props = { sift: Sift; draft: Draft; tell(m: unknown): void };
/** Makes or changes a look. All of Sift shows it meanwhile, and nothing is kept until you save. */
export function Maker({ sift, draft, tell }: Props) {
  const { look } = draft;
  const { suggest } = sift.notices;
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => name.current?.select(), []);
  const solved = useMemo(() => solve(look), [look]);
  const { colours, changed } = solved;
  const colour = (n: 'win' | 'ink', hex: string) => setDraft({ colours: { ...look.colours, [n]: hex } });
  const font = (part: Fonts) => setDraft({ fonts: { ...look.fonts, ...part } });
  const cancel = () => {
    dropDraft();
    suggest('Nothing was kept', { name: 'Undo', run: () => resume(draft) });
  };
  const save = () => {
    const was = looksNow();
    try {
      saveDraft();
      suggest(`Saved ${look.name.trim()}`, { name: 'Undo', run: () => setLooks(was) });
    } catch (e) {
      tell(e instanceof Error ? e.message : e);
    }
  };
  const esc = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    // Esc closes one thing at a time.
    e.preventDefault();
    cancel();
  };
  return (
    <form
      className="lookmaker"
      aria-label={draft.id ? 'Change this look' : 'Make a look'}
      onKeyDown={esc}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2>{draft.id ? 'Change this look' : `A ${look.for} look of your own`}</h2>
      <Row name="Name">
        <input
          ref={name}
          type="text"
          className="field"
          aria-label="Name of the look"
          maxLength={LONGEST_NAME}
          spellCheck={false}
          autoComplete="off"
          value={look.name}
          onChange={(e) => nameDraft(e.target.value)}
        />
      </Row>
      <Row name="Ground" note="What is under the text. Lists, code and buttons go with it">
        <ColourField name="Ground" value={colours.win} onPick={(hex) => colour('win', hex)} />
      </Row>
      <Row name="Text" note="Smaller notes go with it">
        <ColourField name="Text" value={colours.ink} onPick={(hex) => colour('ink', hex)} />
      </Row>
      <Row name="Corners">
        <Size
          name="Corners"
          value={look.corners?.[1] ?? 8}
          min={CORNER.least}
          max={CORNER.most}
          step={1}
          onSize={(n) => setDraft({ corners: corners(n) })}
        />
      </Row>
      <Row
        name="Room"
        note={sift.look.density === 'compact' ? 'Compact is on, and has its own' : 'The space between things'}
      >
        <Size
          name="Room"
          value={look.room ?? 100}
          min={ROOM.least}
          max={ROOM.most}
          step={ROOM.step}
          unit="%"
          onSize={(room) => setDraft({ room })}
        />
      </Row>
      <Row name="Font">
        <Pick value={look.fonts?.text ?? USUAL.text} names={FONTS.text} onPick={(text) => font({ text })} />
      </Row>
      <Row name="Claude's words" note="Always with a serif, so you can tell them apart">
        <Pick value={look.fonts?.claude ?? USUAL.claude} names={FONTS.claude} onPick={(claude) => font({ claude })} />
      </Row>
      <Row name="Font of code">
        <Pick value={look.fonts?.code ?? USUAL.code} names={FONTS.code} onPick={(code) => font({ code })} />
      </Row>
      <BackPart look={look} solved={solved} tell={tell} />
      <AllColours look={look} solved={solved} />
      <output className="mid lookmended">
        {changed.length > 0 &&
          `Sift changed ${changed.length === 1 ? 'one colour' : `${changed.length} colours`} so that all can be read: ${changed.map((n) => WORDS[n].toLowerCase()).join(', ')}.`}
      </output>
      <div className="lookacts">
        <button type="submit" className="btn main" disabled={!look.name.trim()}>
          Save
        </button>
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
