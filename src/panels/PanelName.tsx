import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import type { Section } from '../shell/slots';
import { panelId } from './follow';
import { CORE } from './layouts';
import { numberOf } from './numbers';
import { PanelMenu } from './PanelMenu';
import { lineUp, moveBeside } from './places';
import { useDrag } from './useDrag';

const BY: Record<string, 1 | -1> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };

/** Drops a panel or a section where you let it go. `sections` are those of the PR you are on. */
export function useDrop({ shell, layout }: Sift, sections: Section[], nameOf: (id: string) => string) {
  return useDrag(shell.setOver, layout.now.way, (id, { to, near }) => {
    if (to !== 'brief') return layout.move(id, nameOf(id), to, near);
    layout.toBrief(id);
    if (!near) return;
    const all = lineUp(
      sections.map((s) => s.id),
      shell.order,
    );
    shell.setOrder(moveBeside(all, id, near.id, near.after));
  });
}

type Props = { sift: Sift; id: string; name: string; sections?: Section[] };
/** The name of a panel, to drag it by, and the menu beside it. ⌥ with an arrow moves it within its place. */
export function PanelName({ sift, id, name, sections = [] }: Props) {
  const { layout } = sift;
  const drag = useDrop(sift, sections, () => name);
  const number = numberOf(layout.mine, id);
  return (
    <>
      <button
        type="button"
        className="pname"
        id={panelId(id)}
        title="Drag it to another place"
        onPointerDown={drag.start(id)}
        onClick={(e) => {
          if (!drag.dragged.current) e.currentTarget.nextElementSibling?.querySelector('button')?.click();
        }}
        onKeyDown={(e) => {
          const by = e.altKey && BY[e.key];
          if (!by) return;
          e.preventDefault();
          e.stopPropagation();
          layout.step(id, by);
        }}
      >
        <span>{name}</span>
        {number && <Key id={number} />}
      </button>
      <PanelMenu sift={sift} id={id} name={name} />
    </>
  );
}

/** The list, the brief and the code show no name of their own. Theirs comes down from the top edge. */
export const PanelHandle = ({ sift, id }: { sift: Sift; id: keyof typeof CORE }) => (
  <div className="hand">
    <div>
      <PanelName sift={sift} id={id} name={CORE[id]} />
    </div>
  </div>
);
