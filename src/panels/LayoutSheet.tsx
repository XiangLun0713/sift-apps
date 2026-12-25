import { useEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { LayoutIcon } from '../Icons';
import { type KeyId, keyLabel, pressed } from '../keys';
import { LAYOUT_IDS, LAYOUTS } from './layouts';

const STEPS: Partial<Record<KeyId, 1 | -1>> = { previousPlace: -1, previousPr: -1, nextPlace: 1, nextPr: 1 };

/** The names of the layouts, each with a drawing of it. A number, or the arrows and ⏎, picks one. */
export function LayoutSheet({ sift: { layout }, onClose }: { sift: Sift; onClose(): void }) {
  const tiles = useRef<HTMLDivElement>(null);
  const pick = (id: (typeof LAYOUT_IDS)[number]) => {
    layout.choose(id);
    onClose();
  };
  const latest = useRef({ pick, onClose });
  latest.current = { pick, onClose };
  useEffect(() => {
    const all = () => [...(tiles.current?.querySelectorAll('button') ?? [])];
    all()
      .find((b) => b.ariaPressed === 'true')
      ?.focus();
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const id = LAYOUT_IDS[Number(e.key) - 1];
      const key = pressed(e);
      const by = key && STEPS[key];
      if (id) latest.current.pick(id);
      else if (by) {
        const at = all().indexOf(document.activeElement as HTMLButtonElement);
        all()[(at + by + LAYOUT_IDS.length) % LAYOUT_IDS.length]?.focus();
      } else if (key === 'layouts') latest.current.onClose();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    // biome-ignore lint/a11y/useKeyWithClickEvents: esc is handled for the whole window
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask lays" role="dialog" aria-label="Layout">
        <h3>Layout</h3>
        <p className="mid">Sift keeps the one you pick, for every PR.</p>
        <div ref={tiles}>
          {LAYOUT_IDS.map((id, i) => (
            <button type="button" key={id} aria-pressed={layout.chosen === id} onClick={() => pick(id)}>
              <span className={`mini ${id}`} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="n">
                <b>{LAYOUTS[id].name}</b>
                <kbd>{i + 1}</kbd>
              </span>
              <span className="mid">{LAYOUTS[id].about}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Stands in the strip at the foot of the list. */
export const LayoutButton = ({ sift: { layout, sheet } }: { sift: Sift }) => (
  <button
    type="button"
    className="btn bare ico"
    aria-label="Layout"
    data-tip={`Layout: ${LAYOUTS[layout.chosen].name} ${keyLabel('layouts')}`}
    aria-expanded={sheet.panel === sheetOf('panels')}
    onClick={() => sheet.setPanel(sheetOf('panels'))}
  >
    <LayoutIcon />
  </button>
);
