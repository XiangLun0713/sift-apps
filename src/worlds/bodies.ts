import { bake, outlines, type Piece, type Room } from './tape';
import { type Arrive, CURVES, LIMBO, MOST_LEAVE, MOST_LETTERS, now, type Sense, type Things } from './things';

/** Sift's choreography. It builds every element itself; a theme only hands over the numbers in `Things`. */
type Tape = { all: Animation[]; row: Animation; ghost: HTMLElement; home: DOMRect };
/** Milliseconds. A film played backwards from its very start would begin at its end, so one that has barely begun is dropped. */
const BARELY = 40;
const row = (key: string) => document.querySelector<HTMLElement>(`#rows .row[data-pr="${CSS.escape(key)}"]`);
const el = (css: string) => {
  const e = document.createElement('div');
  e.style.cssText = css;
  return e;
};
const boxOf = (e: Element) => e.getBoundingClientRect();

/** Each letter as a thing of its own, on a copy that nobody reads or presses. */
function letters(from: HTMLElement) {
  const made: HTMLElement[] = [];
  const texts: Text[] = [];
  const walk = document.createTreeWalker(from, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) texts.push(walk.currentNode as Text);
  for (const t of texts) {
    const all = document.createDocumentFragment();
    for (const word of t.data.split(/(\s+)/)) {
      if (!word.trim() || made.length >= MOST_LETTERS) {
        all.append(word);
        continue;
      }
      const w = el('display:inline-block;white-space:nowrap');
      for (const c of word) {
        const s = document.createElement('span');
        s.textContent = c;
        s.style.display = 'inline-block';
        made.push(s);
        w.append(s);
      }
      all.append(w);
    }
    t.replaceWith(all);
  }
  return made;
}

export class Bodies {
  tapes = new Map<string, Tape>();
  held: { all: Animation[]; under: HTMLElement; row: HTMLElement; key: string } | null = null;
  constructor(
    readonly things: Things,
    readonly senses: () => Record<Sense, number>,
  ) {}

  /** `lasts` is Sift's own hold. */
  press(key: string, lasts: number) {
    this.release();
    const r = row(key);
    if (!r) return;
    const { hold } = this.things;
    const b = boxOf(r);
    // Light or shadow is drawn only round the box. Nothing new ever stands behind the words of the row.
    const under = el(
      `position:fixed;pointer-events:none;z-index:40;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;` +
        `border-radius:6px;box-shadow:${hold.under === 'shadow' ? `9px 9px 0` : `0 0 22px 6px`} ${hold.colour}`,
    );
    document.body.append(under);
    const time = { duration: lasts, fill: 'forwards' as const, easing: 'cubic-bezier(.3,0,.6,1)' };
    const all = [
      r.animate(
        { translate: ['0 0', `0 ${hold.lift}px`], scale: [1, hold.scale], rotate: ['0deg', `${hold.turn}deg`] },
        time,
      ),
      under.animate(
        {
          translate: ['0 0', `0 ${hold.lift}px`],
          scale: [1, hold.scale],
          rotate: ['0deg', `${hold.turn}deg`],
          opacity: [0, 1],
        },
        time,
      ),
    ];
    this.held = { all, under, row: r, key };
  }
  release() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    if (Number(h.all[0]!.currentTime ?? 0) < BARELY) return this.drop(h);
    for (const a of h.all) {
      a.updatePlaybackRate(-4);
      a.play();
    }
    void h.all[0]!.finished.then(() => this.drop(h));
  }
  drop(h: NonNullable<Bodies['held']>) {
    for (const a of h.all) a.cancel();
    h.under.remove();
  }

  /** The PR was decided. Sift has already gone on; this is only its ghost. */
  leave(key: string) {
    if (this.held) this.drop(this.held);
    this.held = null;
    const r = row(key);
    if (!r) return;
    const m = now(this.things.leave, this.senses());
    const b = boxOf(r);
    const list = r.closest('.panel') ?? r.parentElement!;
    const brief = document.querySelector('.panel[data-panel="brief"]') ?? list;
    const [l, s] = [boxOf(list), boxOf(brief)];
    // A ring turns in the open part of the brief, under its last words and over the undo message.
    const words = Math.max(s.y, ...[...(brief.querySelector('#brief')?.children ?? [])].map((e) => boxOf(e).bottom));
    const open = s.bottom - 90 - words;
    const room: Room = {
      floor: Math.min(l.bottom, document.querySelector('#act')?.getBoundingClientRect().top ?? l.bottom) - 16,
      centre: [s.x + s.width / 2, words + open / 2],
      radius: Math.max(24, Math.min(s.width * 0.4, open / 2 - 10)),
      open: { x: s.x + 24, y: words + 12, width: s.width - 48, height: Math.max(40, open - 24) },
      tight: open < 90,
    };
    // It wears the list's colours, so the sheet of the theme paints it as it painted the row.
    const ghost = el('');
    ghost.className = 'panel ghost';
    ghost.dataset.panel = 'list';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    const copy = r.cloneNode(true) as HTMLElement;
    copy.classList.remove('out');
    copy.removeAttribute('aria-current');
    copy.removeAttribute('data-pr');
    copy.style.cssText = `position:fixed;margin:0;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px`;
    ghost.append(copy);
    document.body.append(ghost);
    // A row cuts off what leaves its lines. A body that comes apart must not be cut.
    for (const e of copy.querySelectorAll<HTMLElement>('*')) e.style.overflow = 'visible';
    let pieces = [copy];
    if (m.cut === 'letters') {
      pieces = letters(copy);
      copy.style.background = 'none';
      for (const g of copy.querySelectorAll<HTMLElement>('.g')) g.style.opacity = '0';
      for (const p of pieces)
        p.style.cssText += `;color:${m.ink};text-shadow:0 0 6px ${m.back},0 0 2px ${m.back};font-weight:700`;
    } else if (m.cut !== 'whole') {
      copy.style.background = m.back;
      for (const e of copy.querySelectorAll<HTMLElement>('.t,.s,.s *')) e.style.color = m.ink;
    }
    const cuts = outlines(m.cut);
    if (cuts.length) {
      pieces = cuts.map((c) => {
        const piece = copy.cloneNode(true) as HTMLElement;
        piece.style.clipPath = c.clip;
        piece.style.transformOrigin = `${c.x + c.width / 2}% ${c.y + c.height / 2}%`;
        return piece;
      });
      copy.replaceWith(...pieces);
    }
    if (m.way === 'stay') copy.style.transformOrigin = 'left';
    const share = (n: number, of: number) => (n / 100) * of;
    const boxes: Piece[] = cuts.length
      ? cuts.map((c) => ({
          ...{ x: b.x + share(c.x, b.width), y: b.y + share(c.y, b.height) },
          ...{ width: share(c.width, b.width), height: share(c.height, b.height), whole: b },
        }))
      : pieces.map(boxOf);
    let hit = 0;
    const all = pieces.map((p, i) => {
      const t = bake(m, boxes[i]!, i, pieces.length, room);
      hit = t.hit;
      return p.animate(t.frames, { duration: t.total, fill: 'forwards' });
    });
    // The real row stays where it was and can be pressed. It is only not seen while its body is out.
    const hole = r.animate({ opacity: [0, 0, 0.38], offset: [0, 0.92, 1] }, { duration: MOST_LEAVE + LIMBO });
    if (hit && m.dust) {
      const low = room.floor;
      for (let i = 0; i < m.dust; i++) {
        const side = i % 2 ? 1 : -1;
        const size = 4 + (i % 4) * 3;
        const d = el(
          `position:fixed;left:${b.x + b.width / 2 + side * (b.width / 2 - 30)}px;top:${low - size}px;width:${size}px;height:${size}px;background:${m.back}`,
        );
        ghost.append(d);
        all.push(
          d.animate(
            {
              translate: ['0 0', `${side * (10 + i * 5)}px ${-18 - ((i * 13) % 46)}px`, `${side * (16 + i * 8)}px 6px`],
              opacity: [0, 1, 0],
            },
            { duration: 620, delay: hit, easing: 'ease-out', fill: 'both' },
          ),
        );
      }
    }
    if (hit && m.shake)
      for (const wall of document.querySelectorAll('.panel:not(.ghost), #bar, #act'))
        all.push(
          wall.animate(
            { translate: ['0 0', `0 ${m.shake}px`, `0 ${-m.shake / 2}px`, `0 ${m.shake / 4}px`, '0 0'] },
            { duration: 260, delay: hit },
          ),
        );
    const tape = { all, row: hole, ghost, home: b };
    this.tapes.set(key, tape);
    // When the tape has run out, GitHub has it.
    void all[0]!.finished.then(
      () => this.tapes.get(key) === tape && this.forget(key),
      () => {},
    );
  }
  /** Undo plays the same tape backwards, fast, from wherever it has got to. */
  back(key: string) {
    const t = this.tapes.get(key);
    if (!t) return;
    const now = row(key)?.getBoundingClientRect();
    // The list was scrolled or sorted meanwhile, so the way back would lead to the wrong place.
    if (!now || Math.hypot(now.x - t.home.x, now.y - t.home.y) > 4) return this.forget(key);
    const at = Number(t.all[0]!.currentTime ?? 0);
    if (at < BARELY) return this.forget(key);
    const way = Math.min(at, this.things.leave.ms);
    // The long wait is skipped over, so that coming back never takes longer than 420 ms.
    for (const a of t.all) if (Number(a.currentTime) > way) a.currentTime = way;
    for (const a of t.all) {
      a.updatePlaybackRate(-Math.max(1, way / 420));
      a.play();
    }
    t.row.cancel();
    t.row = row(key)?.animate({ opacity: [0, 0, 1], offset: [0, 0.8, 1] }, { duration: Math.min(420, way) }) ?? t.row;
    void t.all[0]!.finished.then(
      () => this.forget(key),
      () => {},
    );
  }
  forget(key: string) {
    const t = this.tapes.get(key);
    if (!t) return;
    this.tapes.delete(key);
    for (const a of [...t.all, t.row]) a.cancel();
    t.ghost.remove();
  }

  /** A real thing arrives. It is where it belongs within a quarter of a second, and can be pressed at once. */
  arrive(e: Element | null, how: Arrive) {
    if (!e || !how.ms) return;
    e.animate(
      [
        { translate: `${how.x}px ${how.y}px`, rotate: `${how.turn}deg`, scale: how.scale, opacity: 0.55 },
        { translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 },
      ],
      { duration: how.ms, easing: CURVES[how.curve] },
    );
  }
  /** The window changed under them: what is out is let go, for it would come back to the wrong place. */
  settle() {
    for (const k of [...this.tapes.keys()]) this.forget(k);
  }
  stop() {
    this.release();
    for (const k of [...this.tapes.keys()]) this.forget(k);
  }
}
