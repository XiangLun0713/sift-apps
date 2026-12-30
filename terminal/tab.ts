import type { Terminal } from '@xterm/xterm';
import { type Here, type Look, shell, type Started } from '../src/api/shell';
import { make } from './dom';
import { fit, screen, TIDY } from './screen';

/** Sends in the order it was typed. What comes while one part is on its way goes along with the next. */
function sender(id: number) {
  let [waits, busy] = ['', false];
  const send = async () => {
    if (busy || !waits) return;
    busy = true;
    const text = waits;
    waits = '';
    await shell.write(id, text).catch(() => {});
    busy = false;
    void send();
  };
  return (text: string) => {
    waits += text;
    void send();
  };
}

/** What the terminal itself says to a program that asks: what it is, where the cursor stands, or its colours. */
const ANSWER = /^(?:\[[?>]?[\d;]*[$cnRty]|\[[IO]$|[P\]])/;
const isAnswer = (text: string) => text.startsWith('\x1b') && ANSWER.test(text.slice(1));

/** How long a shell has to be quiet before its branch is looked up again. */
const QUIET = 500;

/** The shell of one repository, and its text. The text stays when the shell ends and another one starts. */
export class Tab {
  readonly box = make('div', { className: 'screen' });
  readonly term: Terminal;
  started: Started | null = null;
  starting = false;
  /** Whether you may type. */
  live = false;
  /** Whether anything was typed in it. Then it can stand in another folder, or have half a command in it. */
  used = false;
  /** Until it has written something. A letter that is there before the prompt is written twice. */
  private quiet = false;
  private began: string | null = null;
  private send: (text: string) => void = () => {};
  private early = '';
  private moved = false;
  private timer = 0;

  constructor(
    readonly repo: string,
    look: Look,
    room: HTMLElement,
    private readonly changed: () => void,
    seen: () => boolean,
  ) {
    this.term = screen(look);
    room.append(this.box);
    this.term.open(this.box);
    fit(this.term, this.box);
    // What an input method wrote comes here without a key. While nobody sees it, only an answer of the terminal to a
    // program goes through, and each of those begins with an escape.
    this.term.onData((text) => (seen() || text.startsWith('\x1b')) && this.type(text));
    this.term.onResize((size) => {
      if (this.live) shell.resize(this.started!.id, size).catch(() => {});
    });
  }

  /** Whose code stands in its folder: a name, or whether Sift knows that it is yours. On another branch it is other code. */
  get code() {
    const { author, known } = (this.started?.branch === this.began && this.started) || { author: null, known: true };
    return { author, known };
  }

  /** What you typed or pasted. Before the shell is there it waits, so that no first letter is lost. */
  type(text: string) {
    // A shell can ask the terminal something as it starts, and the answer comes by here too.
    if (!isAnswer(text)) this.used = true;
    if (this.starting || (this.live && this.quiet)) this.early += text;
    else if (this.live) {
      this.send(text);
      if (text.includes('\r')) {
        this.moved = true;
        this.settle();
      }
    }
  }

  async start(here: Here, own: boolean) {
    if (this.starting || this.live) return;
    this.starting = true;
    this.quiet = true;
    this.used = false;
    this.changed();
    try {
      let id = -1;
      const started = await shell.start(here.n, own, { cols: this.term.cols, rows: this.term.rows }, (part) => {
        const bytes = new Uint8Array(part);
        this.term.write(bytes, () => void shell.took(id, bytes.length).catch(() => {}));
        this.speaks();
        this.settle();
      });
      id = started.id;
      if (this.started) this.term.write(TIDY);
      this.started = started;
      this.began = started.branch;
      this.live = true;
      this.send = sender(id);
      // One that never writes anything can still be typed in.
      setTimeout(() => this.speaks(), 1000);
      // The panel may have changed its size meanwhile.
      shell.resize(id, { cols: this.term.cols, rows: this.term.rows }).catch(() => {});
    } finally {
      this.starting = false;
      if (!this.quiet) this.speaks();
      if (!this.live) this.early = '';
      this.changed();
    }
  }

  private speaks() {
    this.quiet = false;
    if (!this.live || this.starting) return;
    const { early } = this;
    this.early = '';
    if (early) this.type(early);
  }

  /** You may have changed the branch with what you ran. What the shell wrote is not looked at, only that it is quiet. */
  private settle() {
    clearTimeout(this.timer);
    if (this.moved) this.timer = window.setTimeout(() => void this.lookUp(), QUIET);
  }
  async lookUp() {
    this.moved = false;
    if (!this.live) return;
    const branch = await shell.branch(this.started!.id).catch(() => null);
    if (branch === null || !this.started || branch === this.started.branch) return;
    this.started = { ...this.started, branch };
    this.changed();
  }

  ended() {
    this.live = false;
    this.term.write(`${TIDY}The shell has ended.\r\n`);
    this.changed();
  }
  remove() {
    clearTimeout(this.timer);
    this.live = false;
    this.term.dispose();
    this.box.remove();
  }
}
