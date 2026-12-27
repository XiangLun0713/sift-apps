import { fetchBag, handIn, pair, Refused, Unpaired } from './mac';
import { due, type Held, markSent, nameOf, type Open, open, UNDO_MS, undoable, unpack, waiting } from './outbox';

const STORE = 'sift.phone';
const EVERY = 20_000;
const NOTHING: Held = { key: '', bag: null, given: [] };

const load = (): Held => {
  try {
    return { ...NOTHING, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
  } catch {
    return NOTHING;
  }
};
let held = load();
let skipped: string[] = [];
let near: boolean | null = null;
let problem = '';
/** Your own words for a question that came without any, kept while the page is drawn again. */
let words = '';
/** On an iPhone, a page in Safari and one on the Home Screen do not share what they keep. */
let anyway = false;

function save(next: Held) {
  held = next;
  try {
    localStorage.setItem(STORE, JSON.stringify(held));
  } catch {
    problem = 'This phone has no room to keep your answers. Free some space before you go on.';
  }
}

type Kid = Node | string | false | null | undefined;
/** Everything on the page is made here, and text is only ever text. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'autocomplete'>> & { autocomplete?: string } = {},
  ...kids: Kid[]
) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => !!k).map((k) => k as Node | string));
  return node;
}
/** Claude's words, with `code` set as code. */
const said = (text: string) => text.split(/`([^`]+)`/).map((t, i) => (i % 2 ? el('code', {}, t) : t));
const button = (text: string, onclick: () => void, className = '') =>
  el('button', { type: 'button', onclick, className }, text);
const s = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const time = (seconds: number) =>
  new Date(seconds * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Safari on a Mac knows `standalone` too, but a Mac has no touch screen. */
const onIphone = 'standalone' in navigator && navigator.maxTouchPoints > 0;
const inSafari = onIphone && !(navigator as { standalone?: boolean }).standalone;

async function doPair(code: string) {
  problem = '';
  try {
    const { key } = await pair(
      code.replace(/\D/g, ''),
      /iPad/.test(navigator.userAgent) ? 'iPad' : onIphone ? 'iPhone' : 'Phone',
    );
    save({ ...NOTHING, key });
    history.replaceState(null, '', location.pathname);
    void navigator.storage?.persist?.();
    void sync();
  } catch (e) {
    problem = !(e instanceof Refused)
      ? 'Your Mac did not answer. Check that both are on the same wifi.'
      : e.left
        ? `That is not the code. ${e.left === 1 ? '1 try' : `${e.left} tries`} left.`
        : 'That code has ended. Show a new one on the Mac.';
  }
  draw();
}

function pairing(): Kid[] {
  if (inSafari && !anyway)
    return [
      el('h1', {}, 'Put Sift on your Home Screen'),
      el('p', {}, 'Tap Share, then Add to Home Screen. Open Sift from there, and it works without a signal too.'),
      button('Carry on in Safari', () => {
        anyway = true;
        draw();
      }),
    ];
  const box = el('input', {
    id: 'digits',
    inputMode: 'numeric',
    autocomplete: 'one-time-code',
    maxLength: 9,
    // What follows the dot is for the app.
    value: location.hash.slice(1).split('.')[0]!.replace(/\D/g, ''),
  });
  const form = el(
    'form',
    {
      onsubmit: (e: Event) => {
        e.preventDefault();
        void doPair(box.value);
      },
    },
    el('label', { htmlFor: 'digits' }, 'The code on your Mac'),
    box,
    el('button', { type: 'submit', className: 'main' }, 'Pair'),
  );
  return [
    el('h1', {}, 'Pair with your Mac'),
    el('p', {}, 'In Sift on your Mac, open Settings, then Phone, and show the code.'),
    form,
  ];
}

const status = () => {
  const { bag, given } = held;
  const n = waiting(given);
  const where = near ? 'Your Mac is in reach.' : bag ? `Packed at ${time(bag.at)}. Your Mac is out of reach.` : '';
  return `${where}${n ? ` ${s(n, 'answer')} waiting for it.` : ''}`.trim();
};

function answer({ pr, q }: Open, say: 'fine' | 'ask', text = '') {
  const id = crypto.randomUUID();
  const one = { id, pr: pr.key, commit: pr.commit, question: q.name, say, text, at: Date.now() };
  save({ ...held, given: [...held.given, one] });
  words = '';
  setTimeout(() => void sync(), UNDO_MS + 50);
  draw(true);
}

function question(o: Open, left: number): Kid[] {
  const { pr, q } = o;
  const own = !q.comment && el('textarea', { id: 'words', rows: 3, maxLength: 3000, value: words });
  const ask = button(`Ask ${pr.author}`, () => answer(o, 'ask', own ? own.value.trim() : ''));
  if (own) {
    ask.disabled = !words.trim();
    own.oninput = () => {
      words = own.value;
      ask.disabled = !words.trim();
    };
  }
  const { risk } = pr;
  return [
    el(
      'p',
      { className: 'meta' },
      el('span', { className: `risk ${risk ?? ''}` }, risk ? `${risk} risk` : 'risk not known'),
      ` ${pr.pr.repo} #${pr.pr.number}, ${pr.author}. ${s(left, 'question')} left.`,
    ),
    el('h1', { tabIndex: -1 }, ...said(q.question)),
    !!q.why && el('p', { className: 'claude' }, ...said(q.why)),
    !!q.unsure && el('p', {}, `${pr.author} said: ${q.unsure}`),
    el('p', { className: 'path' }, `${q.path}:${q.line}`),
    q.code.length
      ? el(
          'pre',
          { tabIndex: 0, ariaLabel: 'Code' },
          ...q.code.map((l) =>
            el('span', { className: l.type === '+' ? 'a' : l.type === '-' ? 'd' : '' }, `${l.type}${l.text}\n`),
          ),
        )
      : el('p', {}, 'The code is too long to pack. Skip it and look on your Mac.'),
    q.comment
      ? el('p', { className: 'draft' }, `Asking puts this in your review: “${q.comment}”`)
      : el('label', { htmlFor: 'words' }, `What to ask ${pr.author}`),
    own,
    el(
      'div',
      { className: 'acts' },
      button("It's fine", () => answer(o, 'fine'), 'main'),
      ask,
      left > 1 &&
        button(
          'Skip',
          () => {
            skipped = [...skipped.filter((x) => x !== nameOf(o)), nameOf(o)];
            words = '';
            draw(true);
          },
          'bare',
        ),
    ),
    el(
      'details',
      {},
      el('summary', {}, pr.title),
      el('p', { className: 'claude' }, ...said(pr.summary || 'There is no summary yet.')),
    ),
  ];
}

function done(): Kid[] {
  const { bag, given } = held;
  if (!bag)
    return [
      el('h1', {}, near === false ? 'Your Mac is out of reach' : 'Fetching your queue'),
      el('p', {}, 'Keep both on the same wifi, with Sift open on the Mac.'),
    ];
  return [
    el('h1', { tabIndex: -1 }, given.length ? 'Every question is answered' : 'There are no questions'),
    el('p', {}, 'Finish the reviews on your Mac. Nothing is posted before you do.'),
    bag.more > 0 && el('p', {}, `${s(bag.more, 'pull request')} without questions to read there.`),
  ];
}

let drawn = '';
/** `moved` puts the reader at the top of what is new. */
function draw(moved = false) {
  const now = Date.now();
  const all = open(held, skipped);
  const last = undoable(held.given, now);
  // Nothing is drawn again without news, or it would take the cursor out of what you type.
  const next = JSON.stringify([held.key, held.bag, held.given, skipped, near, problem, last?.id, anyway]);
  if (next === drawn) return;
  drawn = next;
  const app = document.getElementById('app')!;
  const typing = document.activeElement?.id;
  const first = all[0];
  app.replaceChildren(
    ...[
      held.key && el('p', { id: 'status', role: 'status' }, status()),
      problem && el('p', { className: 'problem', role: 'alert' }, problem),
      ...(!held.key ? pairing() : first ? question(first, all.length) : done()),
    ].filter((x): x is Node | string => !!x),
  );
  document.getElementById('undo')!.replaceChildren(
    ...(last
      ? [
          el('span', {}, last.say === 'fine' ? 'Marked as fine' : 'Asked'),
          button('Undo', () => {
            save({ ...held, given: held.given.filter((g) => g.id !== last.id) });
            draw(true);
          }),
        ]
      : []),
  );
  if (moved) {
    scrollTo(0, 0);
    app.querySelector<HTMLElement>('h1')?.focus();
  } else if (typing === 'words' || typing === 'digits') document.getElementById(typing)?.focus();
}

let busy = false;
/** Hands in what is waiting, then takes the newest queue. */
async function sync() {
  if (busy || !held.key) return draw();
  busy = true;
  try {
    const ready = due(held.given, Date.now());
    if (ready.length) {
      await handIn(held.key, ready);
      save({
        ...held,
        given: markSent(
          held.given,
          ready.map((a) => a.id),
        ),
      });
    }
    save(unpack(held, await fetchBag(held.key)));
    near = true;
    problem = '';
  } catch (e) {
    if (e instanceof Unpaired) {
      save(NOTHING);
      problem = 'This phone is no longer paired, so its copy of the queue is deleted.';
    } else if (e instanceof Refused && e.status !== 503) {
      near = true;
      problem = 'Your Mac did not take the answers. They are still here. Update Sift on the Mac.';
    } else near = e instanceof Refused;
  }
  busy = false;
  draw();
}

draw();
void sync();
setInterval(() => {
  if (document.visibilityState === 'visible') void sync();
}, EVERY);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void sync();
});
addEventListener('online', () => void sync());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
