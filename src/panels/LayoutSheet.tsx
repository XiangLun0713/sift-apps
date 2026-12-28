import { useCallback, useEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { LayoutIcon } from '../Icons';
import { type KeyId, keyLabel, pressed } from '../keys';
import { Newer, ToMarket } from '../market/open';
import { useOrigin } from '../market/store';
import { Sheet } from '../Sheet';
import { follow } from './follow';
import { fromLine, LAYOUT_IDS, preset, PRESETS } from './layouts';
import { Mini } from './Mini';
import { OwnLayouts } from './OwnLayouts';
import { RepoLayouts } from './RepoLayouts';
import type { LayoutState } from './useLayout';

const STEPS: Partial<Record<KeyId, 1 | -1>> = { previousPlace: -1, previousPr: -1, nextPlace: 1, nextPr: 1 };

/** The sections you have hidden, and what they are called. */
export const hiddenIn = ({ now, nameOf }: LayoutState) =>
  now.hidden.flatMap((id) => {
    const name = nameOf(id);
    return name ? [[id, name] as const] : [];
  });

const Origin = ({ id }: { id: string }) => (
  <span className="mid">{useOrigin('layouts', id) ? 'From the marketplace' : 'Your own'}</span>
);

/** The names of the layouts, each with a drawing of it. Its number, or the arrows and ⏎, picks one. */
export function LayoutSheet({ sift, onClose }: { sift: Sift; onClose(): void }) {
  const { layout } = sift;
  const tiles = useRef<HTMLDivElement>(null);
  const pick = (id: string) => {
    layout.choose(id);
    onClose();
  };
  const changed = layout.changed(layout.chosen);
  const hidden = hiddenIn(layout);
  const latest = useRef({ pick, onClose });
  latest.current = { pick, onClose };
  const toChosen = useCallback(() => tiles.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus(), []);
  useEffect(() => {
    toChosen();
    const all = () => [...(tiles.current?.querySelectorAll('button') ?? [])];
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const id = LAYOUT_IDS.find((l) => PRESETS[l].key === e.key);
      const key = pressed(e);
      const by = key && STEPS[key];
      if (id) latest.current.pick(id);
      else if (by) {
        const at = all().indexOf(document.activeElement as HTMLButtonElement);
        all()
          .at((at + by) % all().length)
          ?.focus();
      } else if (key === 'layouts') latest.current.onClose();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, [toChosen]);
  return (
    <Sheet name="Layout" className="ask lays" onClose={onClose}>
      <h3>Layout</h3>
      <p className="mid">
        Sift keeps the one you pick
        {layout.byRepo.remembers ? ', and in a PR it is for its repository' : ', for every PR'}. Drag a panel by its
        name to move it, or use the menu beside the name. The list, the brief and the code show theirs at the top edge.
      </p>
      <div className="tiles" ref={tiles}>
        {LAYOUT_IDS.map((id) => (
          <button type="button" key={id} aria-pressed={layout.chosen === id} onClick={() => pick(id)}>
            <Mini layout={layout.chosen === id ? layout.now : preset(id)} />
            <span className="n">
              <b>{PRESETS[id].name}</b>
              <kbd>{PRESETS[id].key}</kbd>
            </span>
            <span className="mid">{layout.changed(id) ? 'Changed by you' : PRESETS[id].about}</span>
          </button>
        ))}
        {layout.saved.map(({ id, name, line }) => (
          <button type="button" key={id} aria-pressed={layout.chosen === id} onClick={() => pick(id)}>
            <Mini layout={fromLine(line)!} />
            <b className="own">{name}</b>
            <Origin id={id} />
          </button>
        ))}
      </div>
      <OwnLayouts layout={layout} toChosen={toChosen} />
      {layout.own && <Newer sift={sift} kind="layouts" id={layout.own.id} />}
      <div className="also">
        <ToMarket sift={sift} kind="layouts" />
        <button type="button" className="btn sm" onClick={() => sift.spaces.open('save')}>
          Save as a workspace
        </button>
      </div>
      {(changed || hidden.length > 0) && (
        <div className="also">
          {changed && (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                layout.putBack();
                onClose();
              }}
            >
              Put {layout.title} back
            </button>
          )}
          {hidden.map(([id, name]) => (
            <button
              type="button"
              className="btn sm"
              key={id}
              onClick={() => {
                layout.unhide(id);
                layout.show(id);
                onClose();
                follow(id);
              }}
            >
              Show {name}
            </button>
          ))}
        </div>
      )}
      <RepoLayouts sift={sift} />
    </Sheet>
  );
}

/** Stands in the strip at the foot of the list. */
export const LayoutButton = ({ sift: { layout, sheet } }: { sift: Sift }) => (
  <button
    type="button"
    className="btn bare ico"
    aria-label="Layout"
    data-tip={`Layout: ${layout.title}${layout.changed(layout.chosen) ? ', changed' : ''} ${keyLabel('layouts')}`}
    aria-expanded={sheet.panel === sheetOf('panels')}
    onClick={() => sheet.setPanel(sheetOf('panels'))}
  >
    <LayoutIcon />
  </button>
);
