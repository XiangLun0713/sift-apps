type Props<K extends keyof HTMLElementTagNameMap> = Partial<HTMLElementTagNameMap[K]>;
/** An element with its words in it. They are always text, never code. */
export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<K> = {},
  ...inside: (Node | string)[]
) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...inside);
  return e;
}
export const button = (text: string, onclick: () => void, className = 'btn') =>
  make('button', { type: 'button', className, onclick }, text);

let open: HTMLDialogElement | null = null;
export const isAsking = () => !!open;
/** Asks, with what it is about below. ⌘⏎ says yes, esc says no, and ⏎ alone never says yes by accident. */
export function ask(question: string, about: string, yes: string): Promise<boolean> {
  open?.close();
  return new Promise((done) => {
    const back = document.activeElement;
    const no = button('Cancel', () => end(false));
    const dialog = make(
      'dialog',
      {},
      make('p', {}, question),
      make('pre', { tabIndex: 0 }, about),
      make(
        'div',
        {},
        no,
        button(`${yes} ⌘⏎`, () => end(true), 'btn main'),
      ),
    );
    dialog.setAttribute('aria-label', question);
    const end = (said: boolean) => {
      if (open === dialog) open = null;
      dialog.remove();
      if (back instanceof HTMLElement) back.focus();
      done(said);
    };
    dialog.onclose = () => end(false);
    dialog.onkeydown = (e) => {
      if (e.key === 'Enter' && e.metaKey && !e.repeat) end(true);
      else if (e.key === 'Escape') end(false);
      else return;
      e.preventDefault();
    };
    document.body.append(dialog);
    dialog.showModal();
    open = dialog;
    no.focus();
  });
}
