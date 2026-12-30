/** The page of the terminal. It stands inside Sift's window, but it is a page of its own, and only it reaches a shell. */
import { type Here, type Look, shell } from '../src/api/shell';
import { seen } from '../src/places/seen';
import './index.css';
import { ask, askAgain, button, isAsking, make } from './dom';
import { actOf, starts } from './keys';
import { asksFirst, clean } from './paste';
import { fit, restyle } from './screen';
import { Tab } from './tab';

let shows = false;
let look: Look = { dark: true, code: 12, text: 13 };
let here: Here | null = null;
let tabs: Tab[] = [];
/** The repository in front. It follows the PR you go to, but never while you type in a shell. */
let front = '';
/** You are on a PR of another repository, which comes to the front once you leave the terminal. */
let waits = false;
let problem = '';

const tabRow = make('div', { id: 'tabs' });
const where = make('span', { id: 'where' });
const author = make('span', { id: 'author' });
const go = button("Go to this PR's folder", () => void move());
const again = button('Start again', () => void start());
const room = make('div', { id: 'room' });
const empty = make('button', { type: 'button', id: 'empty', onclick: () => void start() });
const lost = make('div', { id: 'empty' });
room.append(empty, lost);
document.body.append(make('header', { id: 'top' }, tabRow, where, go, again, author), room);

const tabOf = (repo: string) => tabs.find((t) => t.repo === repo);
const short = (repo: string) => repo.slice(repo.indexOf('/') + 1);
/** A shell can only start for the PR you are on. */
const canStart = () => !!here?.yours && here.repo === front;

function drawTabs() {
  const all = [...tabs.map((t) => t.repo), ...(here && !tabOf(here.repo) ? [here.repo] : [])];
  tabRow.replaceChildren(
    ...all.map((repo) => {
      const name = button(short(repo), () => bring(repo), '');
      name.title = repo;
      name.setAttribute('aria-pressed', String(repo === front));
      const item = make('span', { className: repo === front ? 'on' : '' }, name);
      const tab = tabOf(repo);
      if (tab) {
        const close = button('×', () => void shut(tab), '');
        close.title = 'Close';
        close.setAttribute('aria-label', `Close ${short(repo)}`);
        item.append(close);
      }
      return item;
    }),
  );
}

/** Whose code you run, unless it is your own. That goes by the folder the shell stands in first. */
function whose(tab: Tab | undefined, mine: Here | null) {
  const { author: name, known } = tab?.code ?? { author: null, known: true };
  if (name) return `${name} wrote the code in this folder. It runs with your rights.`;
  if (!known) return 'Sift does not know who wrote the code in this folder. It runs with your rights.';
  if (mine?.author) return `${mine.author} wrote this PR. Its code runs with your rights.`;
  return mine?.yours && !mine.known ? 'Sift does not know who wrote this PR. Its code runs with your rights.' : '';
}

function draw() {
  const tab = tabOf(front);
  const mine = here?.repo === front ? here : null;
  const place = tab?.started ?? mine?.yours;
  drawTabs();
  where.replaceChildren(...(place ? [make('b', {}, seen(place.folder)), ` on ${place.branch}`] : []));
  where.title = place ? `Opened in ${seen(place.folder)}` : '';
  const own = mine?.own;
  go.hidden = !own || place?.folder === own.folder;
  go.title = own ? `${seen(own.folder)} on ${own.branch}` : '';
  again.hidden = !tab || tab.live || tab.starting || !canStart();
  author.textContent = whose(tab, mine);
  author.title = author.textContent;
  for (const t of tabs) t.box.hidden = t !== tab;
  const why = seen(problem || mine?.problem || '');
  const begins = !tab?.started && !why && canStart();
  empty.hidden = !begins;
  empty.textContent = tab?.starting
    ? 'Starting'
    : `Click or type to start a shell in ${seen(mine?.yours?.folder ?? '')}`;
  lost.hidden = begins || !!tab?.started;
  lost.replaceChildren(
    ...(why
      ? [
          make('p', {}, why),
          mine?.problem
            ? button('Say where it is', () => void shell.pass('settings'))
            : button('Try again', () => {
                problem = '';
                draw();
              }),
        ]
      : [make('p', {}, mine ? 'Looking for your copy' : 'Select a PR to get a shell in its repository.')]),
  );
}

function focus() {
  const tab = tabOf(front);
  if (isAsking()) return;
  if (tab?.started) tab.term.focus();
  else empty.focus();
}

function bring(repo: string) {
  front = repo;
  waits = false;
  problem = '';
  askAgain();
  draw();
  const tab = tabOf(repo);
  if (tab) fit(tab.term, tab.box);
  if (document.hasFocus()) focus();
}

/** Only what you do yourself comes here: a click, or a key. `typed` is that key. */
async function start(own = false, typed = '') {
  if (!shows || !here || !canStart()) return;
  problem = '';
  let tab = tabOf(front);
  if (!tab) {
    tab = new Tab(front, look, room, draw, () => shows);
    tabs.push(tab);
  }
  const begun = tab.start(here, own);
  if (typed) tab.type(typed);
  tab.term.focus();
  try {
    await begun;
  } catch (e) {
    problem = String(e);
    if (!tab.started) remove(tab);
    else draw();
  }
}

/** Ends the shell, and says whether it did. What still runs in it is named first, and that question must still hold. */
async function end(tab: Tab, holds = () => true): Promise<boolean> {
  if (!tab.live) return true;
  const { id } = tab.started!;
  const at = front;
  const runs = await shell.end(id, false);
  if (runs.length) {
    const sure = await ask(
      `This still runs in ${short(tab.repo)}. End it?`,
      runs.join('\n'),
      'End it',
      () => front === at && holds(),
    );
    if (!sure) return false;
    await shell.end(id, true);
  }
  tab.live = false;
  return true;
}
function remove(tab: Tab) {
  tabs = tabs.filter((t) => t !== tab);
  tab.remove();
  bring(tabOf(front) || !here ? front : here.repo);
}
async function shut(tab: Tab) {
  if (await end(tab)) remove(tab);
}
/** To the folder of the PR you pressed it for. One shell for each repository, so the one in your copy ends first. */
async function move() {
  const tab = tabOf(front);
  const n = here?.n;
  const same = () => here?.n === n;
  if (tab && !(await end(tab, same))) return;
  if (same()) await start(true);
  else if (tab) tab.ended();
}

/**
 * A line that Sift was asked to put there. It is only typed: you press ⏎. It goes only to a shell that nobody typed in
 * yet, because any other can stand in another folder, run a program or have half a command in it.
 */
async function put({ n, own, text }: { n: number; own: boolean; text: string }) {
  const line = clean(text).replaceAll('\n', ' ');
  const place = own ? here?.own : here?.yours;
  const holds = () => shows && here?.n === n;
  if (!holds() || !place || isAsking()) return;
  if (front !== here!.repo) bring(here!.repo);
  const tab = tabOf(front);
  if (tab?.starting) return;
  if (!tab?.live) return start(own, line);
  if (!tab.used && tab.started!.folder === place.folder) {
    tab.type(line);
    return tab.term.focus();
  }
  const question = `You use this shell already. Start a new one in ${seen(place.folder)} for this line?`;
  if (!(await ask(question, line, 'Start', holds))) return;
  if (!(await end(tab, holds))) return;
  // You can go to another PR while the shell ends.
  if (holds()) await start(own, line);
  else tab.ended();
}

function key(e: KeyboardEvent) {
  const act = actOf(e, shows);
  if (act === 'pass') {
    if (isAsking() || tabOf(front)?.started) return;
    // Nobody else keeps esc here, and macOS would leave full screen.
    if (e.key === 'Escape') return e.preventDefault();
    if (!starts(e) || !canStart() || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    return void start(false, e.key);
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  // The key that brought you here can arrive once more, after the keyboard has moved.
  if (act !== 'drop' && performance.now() - came > 250) void shell.pass(act);
}
let came = -1000;
addEventListener('focus', () => {
  came = performance.now();
  void shell.look();
  void tabOf(front)?.lookUp();
  focus();
});
addEventListener('blur', () => waits && here && bring(here.repo));
addEventListener('keydown', key, true);
// Beside a button there is nothing to press, and the cursor would leave the shell.
addEventListener('mousedown', (e) => {
  if (e.target instanceof Element && e.target.closest('#top') && !e.target.closest('button')) e.preventDefault();
});
// What an input method writes comes without a key.
addEventListener('beforeinput', (e) => !shows && e.preventDefault(), true);
addEventListener(
  'paste',
  (e: ClipboardEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    const tab = tabOf(front);
    const text = clean(e.clipboardData?.getData('text/plain') ?? '');
    if (!text || !shows || !tab?.live || isAsking()) return;
    if (!asksFirst(text)) return tab.term.paste(text);
    void ask(
      `Paste these ${text.trimEnd().split('\n').length} lines in ${short(tab.repo)}?`,
      text,
      'Paste',
      () => front === tab.repo && tab.live,
    ).then((yes) => {
      if (yes && shows) tab.term.paste(text);
    });
  },
  true,
);
// On the text the menu copies and pastes. Elsewhere all it has is Reload, which would end every shell without a word.
addEventListener('contextmenu', (e) => {
  if (!(e.target instanceof Element && e.target.closest('.xterm'))) e.preventDefault();
});
// Text or a file that is dropped here would be typed without a word.
for (const name of ['dragover', 'drop'] as const) addEventListener(name, (e) => e.preventDefault(), true);
new ResizeObserver(() => {
  const tab = tabOf(front);
  if (tab) fit(tab.term, tab.box);
}).observe(room);

void shell.hear((news) => {
  if (news.kind === 'ended') return tabs.find((t) => t.live && t.started?.id === news.id)?.ended();
  if (news.kind === 'type') return void put(news);
  const came = news.shows && !shows;
  const other = news.here?.repo !== here?.repo;
  ({ shows, look, here } = news);
  const { style } = document.documentElement;
  style.colorScheme = look.dark ? 'dark' : 'light';
  style.fontSize = `${look.text}px`;
  for (const t of tabs) restyle(t.term, look);
  // Sift can go to another PR by itself. The rest of a line you are typing must not go to another repository.
  const typing = document.hasFocus() && !!tabOf(front);
  if (other && here && here.repo !== front && !typing) return bring(here.repo);
  waits = !!here && (here.repo === front ? false : waits || other);
  askAgain();
  draw();
  const tab = tabOf(front);
  if (tab) fit(tab.term, tab.box);
  if (came && document.hasFocus()) focus();
});
draw();
