import { Terminal } from '@xterm/xterm';
import type { Look } from '../src/api/shell';

/** The colours of Sift, as xterm.js can read them. A name for two colours at once has to be worked out on an element. */
function colours() {
  const probe = document.createElement('i');
  document.body.append(probe);
  const of = (name: string) => {
    probe.style.color = `var(--${name})`;
    return getComputedStyle(probe).color;
  };
  const [src, ink, sel] = [of('src'), of('ink'), of('sel')];
  probe.remove();
  return { background: src, foreground: ink, cursor: ink, cursorAccent: src, selectionBackground: sel };
}
const looks = ({ code }: Look) => ({
  fontSize: code,
  fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--mono').trim(),
  theme: colours(),
});

/**
 * What a program may not do by writing something: name the window (0, 1, 2), say which folder it is in (7), make a link
 * (8), or read and set the clipboard (52). xterm.js opens a link itself, and the others need an add-on. They are taken
 * out here so that none of it can come back with a new version.
 */
const NEVER = [0, 1, 2, 7, 8, 52];

export function screen(look: Look): Terminal {
  const term = new Terminal({
    ...looks(look),
    scrollback: 5000,
    // The colours of a program are made for a dark ground, and Sift can be light.
    minimumContrastRatio: 4.5,
    linkHandler: { activate: () => {} },
  });
  for (const code of NEVER) term.parser.registerOscHandler(code, () => true);
  return term;
}

export const restyle = (term: Terminal, look: Look) => Object.assign(term.options, looks(look));

/** The room for the bar that scrolls. */
const BAR = 14;
type Inner = { _core: { _renderService: { dimensions: { css: { cell: { width: number; height: number } } } } } };
/** How many letters fit. xterm.js does not say publicly how large one is, and its own add-on asks here as well. */
export function fit(term: Terminal, box: HTMLElement) {
  const { width, height } = (term as unknown as Inner)._core._renderService.dimensions.css.cell;
  if (!width || !height || !box.clientWidth) return;
  const cols = Math.max(2, Math.floor((box.clientWidth - BAR) / width));
  const rows = Math.max(1, Math.floor(box.clientHeight / height));
  if (cols !== term.cols || rows !== term.rows) term.resize(cols, rows);
}

/** A program that was ended may have left its marks: another screen, the mouse, a hidden cursor. The text stays. */
export const TIDY = '\x1b[!p\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?25h\x1b[0m\r\n';
