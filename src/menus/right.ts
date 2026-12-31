import { api } from '../api';
import type { Sift } from '../app/useSift';
import type { Seen } from '../feature';
import type { Item } from '../groups';
import { isOpen, isStack, needsYou, sections } from '../List';
import type { Pr } from '../model';
import { CORE } from '../panels/layouts';
import { choicesOf } from '../panels/PanelMenu';
import { guardRow } from '../reading-aids/feature';
import { pathOf, textOf } from '../reading-aids/rows';
import { markedLines } from '../several/pick';
import { nextMorning, tidy, whenWords } from '../snooze';
import type { Side } from '../talk';
import { copy } from './copy';
import type { Entries } from './model';

/** Lets a PR sleep, or wakes it, without going to it first. */
function sleep(sift: Sift, item: Item, until: 'morning' | 'push' | null) {
  const { queue, notices } = sift;
  const keys = item.prs.map((p) => p.key);
  const now = new Date();
  const asleep = (p: Pr) => (until === 'push' ? { commit: p.raw.headRefOid } : { until: nextMorning(now).getTime() });
  queue.setSnoozes((o) => ({
    ...Object.fromEntries(Object.entries(tidy(o, now.getTime())).filter(([k]) => !keys.includes(k))),
    ...(until && Object.fromEntries(item.prs.map((p) => [p.key, asleep(p)]))),
  }));
  const one = isStack(item) ? 'The stack' : item.prs[0]!.title;
  notices.say(
    !until ? `${one} is awake again` : `${one} sleeps until ${until === 'push' ? 'the next push' : whenWords(now)}`,
  );
}

/** The one in front of you goes the way of its button, which may ask what for. */
const openPr = (sift: Sift, pr: Pr) =>
  sift.rows.pr?.key === pr.key ? sift.github() : void api.browse(pr.raw.url).catch(sift.notices.say);

function ofPr(sift: Sift, item: Item, pr: Pr, whole = false): Entries {
  const { queue, moves, sheet } = sift;
  const waits = queue.items.includes(item);
  return [
    sift.rows.selected !== (whole ? `stack:${item.id}` : pr.key) && {
      name: 'Open',
      run: () => moves.select(whole ? `stack:${item.id}` : pr.key),
    },
    !whole && { name: 'Open on GitHub', run: () => openPr(sift, pr) },
    '-',
    whole
      ? {
          name: `Copy ${item.prs.length} links`,
          run: () => copy(sift, item.prs.map((p) => p.raw.url).join('\n'), 'The links'),
        }
      : { name: 'Copy link', run: () => copy(sift, pr.raw.url, 'The link') },
    !whole && { name: 'Copy branch name', run: () => copy(sift, pr.raw.headRefName, 'The branch name') },
    '-',
    waits && item.group !== 'later' && { name: 'Snooze until the morning', run: () => sleep(sift, item, 'morning') },
    waits && item.group !== 'later' && { name: 'Snooze until the next push', run: () => sleep(sift, item, 'push') },
    item.group === 'later' && { name: 'Wake it up', run: () => sleep(sift, item, null) },
    '-',
    waits && { name: `Find PRs from ${pr.author}`, run: () => sheet.search(`from:${pr.author} `) },
  ];
}

function ofGroup(sift: Sift, id: string): Entries {
  const { rows } = sift;
  const s = rows.shown.find((x) => x.id === id);
  if (!s) return [];
  const others = rows.shown.filter((x) => x.id !== id && x.name && isOpen(x, rows.open));
  const flip = (ids: string[]) =>
    rows.setOpen((o) => [...o.filter((x) => !ids.includes(x)), ...ids.filter((x) => !o.includes(x))]);
  const links = s.items.flatMap((i) => i.prs);
  return [
    { name: isOpen(s, rows.open) ? 'Fold' : 'Unfold', run: () => flip([id]) },
    others.length > 0 && { name: 'Fold the others', run: () => flip(others.map((x) => x.id)) },
    '-',
    {
      name: links.length === 1 ? 'Copy its link' : `Copy ${links.length} links`,
      run: () => copy(sift, links.map((p) => `${p.title}\n${p.raw.url}`).join('\n'), 'The links'),
    },
  ];
}

/** The words you marked, or else the line. */
function copyOf(sift: Sift, row: HTMLElement, words: string) {
  return words
    ? { name: 'Copy', run: () => copy(sift, words, 'The text') }
    : { name: 'Copy the line', run: () => copy(sift, textOf(row), 'The line') };
}

function ofLine(sift: Sift, row: HTMLElement, target: Element, words: string): Entries {
  const { rows, review, uses, map } = sift;
  const pr = rows.pr!;
  const path = pathOf(row, pr);
  const marked = markedLines();
  const cell = row.querySelector<HTMLElement>('i[data-side=RIGHT]') ?? row.querySelector<HTMLElement>('i[data-line]');
  const n = Number(cell?.dataset.line);
  const side = cell?.dataset.side as Side;
  const name = target.closest('.nm')?.textContent ?? '';
  // Lines marked in another file, or further down, are not the ones you point at.
  const several = marked && marked.to > marked.from && marked.file.contains(row) && n >= marked.from && n <= marked.to;
  return [
    review.writes &&
      (several
        ? {
            name: `Comment on lines ${marked.from} to ${marked.to}`,
            run: () => review.add(path, marked.to, marked.side, { from: marked.from }),
          }
        : !!n && { name: 'Comment on this line', run: () => review.add(path, n, side) }),
    !!name && { name: `Who else uses ${name}`, run: () => uses.show(name) },
    !!name && { name: `Follow ${name} through the diff`, run: () => map.follow(name) },
    '-',
    copyOf(sift, row, words),
    !!n &&
      side === 'RIGHT' && {
        name: 'Copy link to this line',
        run: () =>
          copy(sift, `${pr.raw.url.replace(/\/pull\/\d+$/, '')}/blob/${pr.raw.headRefOid}/${path}#L${n}`, 'The link'),
      },
    '-',
    { name: row.dataset.guard ? 'Stop guarding this line' : 'Guard this line', run: () => guardRow(sift, row) },
  ];
}

function ofFile(sift: Sift, head: HTMLElement): Entries {
  const { rows, reading, review } = sift;
  const pr = rows.pr!;
  const path = pathOf(head, pr);
  const shut = head.querySelector('.fold')?.getAttribute('aria-expanded') === 'false';
  const others = pr.files!.map((f) => f.path).filter((p) => p !== path);
  return [
    {
      name: reading.viewed[`${pr.key}|${path}`] ? 'Not viewed yet' : 'Mark as viewed',
      run: () => reading.onViewed(path),
    },
    review.writes && { name: 'Comment on the file', run: () => review.add(path, 0, 'RIGHT') },
    '-',
    { name: shut ? 'Unfold' : 'Fold', run: () => reading.onFold(path) },
    others.length > 0 && { name: 'Fold the others', run: () => reading.foldAll(others, true) },
    '-',
    { name: 'Copy path', run: () => copy(sift, path, 'The path') },
  ];
}

const nameOfPanel = (sift: Sift, seen: Seen, id: string) =>
  CORE[id as keyof typeof CORE] ?? sift.layout.nameOf(id) ?? seen.sections.find((s) => s.id === id)?.title ?? id;

/** What a right-click offers here: what you would most likely do with this one thing. Never to approve, post or merge. */
export function rightOf(sift: Sift, seen: Seen, target: Element, words: string): Entries | null {
  // Text boxes keep the menu of macOS, with its spelling and its Look Up.
  if (target.closest('textarea,input:not([type=checkbox]),[contenteditable]')) return null;
  const { rows, queue, threads } = sift;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (link?.protocol === 'https:')
    return [
      { name: 'Open', run: () => link.click() },
      { name: 'Copy link', run: () => copy(sift, link.href, 'The link') },
    ];
  const row = target.closest<HTMLElement>('#rows .row');
  if (row) {
    const { pr: single, stack, partOf } = row.dataset;
    for (const item of [...queue.items, ...queue.mine]) {
      if (item.id === (single ?? stack)) return ofPr(sift, item, item.prs[0]!, !!stack);
      const part = item.prs.find((p) => p.key === partOf);
      if (part) return ofPr(sift, item, part);
    }
    return [];
  }
  const group = target.closest('#rows .grp');
  if (group) {
    const s = rows.shown.find((x) => group.textContent?.startsWith(x.name ?? '-'));
    return s ? ofGroup(sift, s.id) : [];
  }
  if (rows.pr) {
    const talk = target.closest<HTMLElement>('.thr:not(.done)');
    if (talk)
      return [
        { name: 'Reply', run: () => threads.startReply(talk.id) },
        '-',
        {
          name: 'Copy the text',
          run: () => copy(sift, [...talk.querySelectorAll('p')].map((p) => p.textContent).join('\n'), 'The text'),
        },
      ];
    const line = target.closest<HTMLElement>('#diff .l2');
    // The view of a commit has files of its own, so what acts on a file or a line of the PR would take another one.
    if (sift.pane.commit && target.closest('#diff .f')) return line ? [copyOf(sift, line, words)] : [];
    if (line) return ofLine(sift, line, target, words);
    const head = target.closest<HTMLElement>('#diff .fh');
    if (head) return ofFile(sift, head);
  }
  const panel =
    target.closest('.pname')?.id.slice('panel '.length) ??
    target.closest<HTMLElement>('.sec .sh')?.parentElement?.dataset.sec;
  if (panel)
    return choicesOf(sift, panel, nameOfPanel(sift, seen, panel))
      .map(({ key: _, ...c }) => c)
      .flatMap((c, i, all) => (i && c.on === undefined && all[i - 1]!.on !== undefined ? ['-' as const, c] : [c]));
  if (target.closest('#brief .meta')) {
    const item = [...queue.items, ...queue.mine].find((i) => i.prs.some((p) => p.key === rows.pr?.key));
    if (item) return ofPr(sift, item, rows.pr!);
  }
  const under = getSelection()?.toString().trim();
  return under ? [{ name: 'Copy', run: () => copy(sift, under, 'The text') }] : [];
}

/** Sift's own menus need no wider line than this. */
const WIDE = 60;
/** The first few that need you, for the icon at the top of the screen and for the Dock. */
export function waitingOf({ queue, rows, moves, sheet }: Sift, most = 3): Entries {
  const list = sections('queue', queue.items, rows.sorts.queue, rows.flats.queue, rows.known).filter(needsYou);
  return list
    .flatMap((s) => s.items)
    .flatMap((i) => i.prs.find((p) => !queue.doneNow[p.key]) ?? [])
    .slice(0, most)
    .map(({ key, title }) => ({
      id: key,
      name: title.length > WIDE ? `${title.slice(0, WIDE).trimEnd()}…` : title,
      run: () => {
        sheet.setPanel(null);
        moves.show('queue');
        moves.select(key);
      },
    }));
}
