import { flushSync } from 'react-dom';
import { onceDrawn } from '../app/useScroll';
import { follow, panelOf } from './follow';

const CONTROL = 'button,a,summary,label,input,select,textarea';
/** A section where it stands now: in a place of its own, or in the brief. */
const homeOf = (id: string) =>
  panelOf(id) ?? document.querySelector<HTMLElement>(`.panel [data-sec="${CSS.escape(id)}"]`);
/** The part of a section that is the same in both: what is in it, or its menu. Its name opens the menu too. */
const PARTS = ['.sb', '.pmenu'];
const wayTo = (home: Element, e: Element) => {
  const from = e.closest('.pname') ? home.querySelector('.pmenu button')! : e;
  const part = PARTS.find((p) => from.closest(p));
  if (!part) return null;
  const way: number[] = [];
  for (let x = from; !x.matches(part); x = x.parentElement!) way.unshift([...x.parentElement!.children].indexOf(x));
  return { part, way, tag: from.tagName, says: (from.closest(CONTROL) ?? from).textContent };
};
type Way = NonNullable<ReturnType<typeof wayTo>>;
/** The same thing in the section as it stands now. Nothing when it is not surely the same. */
const twinOf = (id: string, { part, way, tag, says }: Way) => {
  const twin = way.reduce<Element | null | undefined>((x, i) => x?.children[i], homeOf(id)?.querySelector(part));
  return twin?.tagName === tag && (twin.closest(CONTROL) ?? twin).textContent === says ? twin : null;
};

/**
 * The press that takes you into a PR can change the layout. A section that moves with it is made again in its new place,
 * and the button under the press is gone before it hears of it. So the press goes on to the same button there.
 */
export function pressIn(e: MouseEvent, enter: (panel: string, section?: string) => void) {
  const { target } = e;
  if (!(target instanceof Element)) return;
  const panel = target.closest<HTMLElement>('.panel')?.dataset.panel;
  if (!panel || panel === 'list') return;
  const section = target.closest<HTMLElement>('[data-sec]')?.dataset.sec;
  const id = section ?? panel;
  const home = homeOf(id);
  const way = home && wayTo(home, target);
  const active = document.activeElement;
  const cursor = active && home?.contains(active) ? wayTo(home!, active) : null;
  const ticked = target instanceof HTMLInputElement && target.checked;
  flushSync(() => enter(panel, section));
  if (target.isConnected) {
    // Drawing puts a box back as it was, and React would then see no press. It does not hear of it when set this way.
    if (target instanceof HTMLInputElement && target.checked !== ticked)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')!.set!.call(target, ticked);
    return;
  }
  e.stopImmediatePropagation();
  e.preventDefault();
  const press = () => {
    const twin = way && twinOf(id, way);
    if (!twin) return false;
    const at = cursor && twinOf(id, cursor);
    if (at instanceof HTMLElement) at.focus({ preventScroll: true });
    twin.scrollIntoView({ block: 'nearest' });
    twin.dispatchEvent(new MouseEvent('click', e));
    return true;
  };
  if (press()) return;
  // Some things are there only once the section has been measured. What still is not found is never guessed.
  onceDrawn(() => {
    if (!press()) follow(id);
  });
}
