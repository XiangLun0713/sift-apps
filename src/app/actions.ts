import { asks, by, fixer } from '../ai/services';
import { partsOf } from '../calm/parts';
import { TOOLS } from '../calm/tools';
import { merging, mineGroupOf, SORTS, sortsOf } from '../groups';
import type { KeyId } from '../keys';
import { opening } from '../List';
import type { Command } from '../Palette';
import { placeOf } from '../panels/layouts';
import { pathOf } from '../reading-aids/rows';
import type { Here } from '../search/results';
import { reviewedNow } from '../service/said';
import { markedLines } from '../several/pick';
import { onceDrawn } from './useScroll';
import type { Sift } from './useSift';

/** Hides the list, or shows it, also when its place is folded. */
function flipList({ look, layout }: Sift) {
  if (layout.form === 'one') return layout.lay(!layout.over);
  const place = placeOf(layout.now, 'list')!;
  if (!layout.now.folded.includes(place)) return look.setList((x) => !x);
  layout.fold(place);
  look.setList(true);
}

/** The author's words are among the facts, so on the calm screen those open with them. */
function flipDescription({ look, shell, calm }: Sift) {
  const there = calm.all || shell.facts;
  shell.setFacts(true);
  look.setDescription((x) => !there || !x);
}
function showTake({ reading, shell, calm }: Sift) {
  const there = calm.all || shell.facts;
  shell.setFacts(true);
  if (there || !reading.take) reading.showTake();
}

/** What undo takes back now: what waits to go to GitHub, as Sift shows it, or else what you let go last. */
export const undoOf = ({ notices: { outbox }, answers }: Sift) => (outbox.label ? outbox.undo : answers.undo());

/** What each key does to the PR you are on. A key that has nothing to do here says so, or stays quiet. */
export function keysOf(s: Sift): Partial<Record<KeyId, (e: KeyboardEvent) => void>> {
  const { rows, moves, reading, review, answers, own, pane, checked, sheet } = s;
  return {
    nextPr: () => moves.step(1),
    previousPr: () => moves.step(-1),
    nextPlace: () => reading.hop(1),
    previousPlace: () => reading.hop(-1),
    scroll: (e) => {
      const column = s.scroll.diff.current;
      const more = !!column && column.scrollHeight - column.scrollTop - column.clientHeight > 8;
      // In focus mode it goes on, once you have seen the end of a part that is longer than the window.
      if (!e.shiftKey && reading.only && !more) return reading.hop(1);
      // At the end of a PR it goes on to what you have not seen.
      if (!e.shiftKey && !s.calm.all && reading.decides && reading.nextUnread()) return;
      s.scroll.page(e.shiftKey ? -1 : 1);
    },
    go: () => {
      if (rows.stack) moves.select(rows.stack.prs[0]!.key);
      else if (rows.pr) s.next.take();
      else if (s.home.on && !s.home.first) s.next.goYours();
      else moves.openFirst();
    },
    queue: () => moves.show('queue'),
    mine: () => moves.show('mine'),
    approve: (e) => s.hold.approve(e.code),
    comment: () => {
      const marked = review.writes ? markedLines() : null;
      const path = marked && pathOf(marked.file, rows.pr!);
      if (marked && path) return review.add(path, marked.to, marked.side, { from: marked.from });
      if (answers.own()) return;
      if (review.writes) review.add(null, 0, 'RIGHT');
      else if (rows.pr?.raw.state === 'OPEN') s.remarks.openSay();
    },
    draft: s.drafting.startDraft,
    keep: answers.keep,
    drop: answers.drop,
    edit: () => {
      if (own.acts) own.openEdit();
      else answers.edit();
    },
    viewed: reading.viewFile,
    snooze: s.snooze.askSnooze,
    focus: () => {
      if (s.calm.focused) moves.leaveFocus();
      else if (!rows.focus) moves.startFocus();
    },
    take: () => showTake(s),
    description: () => {
      flipDescription(s);
      s.layout.turn('brief');
    },
    whole: () => {
      if (reading.canShorten && !pane.commit) reading.flipWhole();
    },
    log: checked.firstLog,
    rerun: checked.rerun,
    merge: () => {
      if (own.acts) own.openOwn();
      else if (own.canReopen) own.reopen();
    },
    update: own.update,
    handOff: own.handOff,
    github: s.github,
    undo: () => undoOf(s)?.(),
    list: () => flipList(s),
    help: () => sheet.setPanel('help'),
    // Only with a key of their own. Their keys with ⌘ also work in a text box.
    search: () => sheet.setPanel('search'),
    find: pane.openFind,
  };
}

/** What ⌘K still offers in the focus mode of the beta: what you can do with this PR, and the way out. */
const isOfThis = ({ group, tool }: Command) =>
  group !== 'panel' &&
  group !== 'setting' &&
  tool !== 'views' &&
  (tool === 'focus' || !(tool && TOOLS[tool] === 'list'));

/** The actions in ⌘K. Only those that can do something now are listed. */
export function commandsOf(s: Sift): Command[] {
  const { rows, moves, reading, review, own, pane, checked, sheet, look, claude } = s;
  const { pr, view, stack, sorts, sortBy, flats, setFlats, running } = rows;
  const { acts, behind, canUpdate, canReopen } = own;
  const { draft, writes, stale } = review;
  const all: (Command | false | undefined)[] = [
    writes && !draft && { name: 'Approve', group: 'act', often: true, key: 'approve', run: s.hold.ask },
    review.canSend && {
      name: 'Finish the review',
      group: 'act',
      often: true,
      key: 'confirm',
      also: 'approve comment request changes post send',
      run: s.hold.ask,
    },
    writes &&
      asks(s.config, 'review') &&
      (stale || !draft?.claude) && {
        name: stale ? 'Check the draft against the new code' : `Draft a review with ${by('review')}`,
        tool: 'draft',
        group: 'act',
        often: true,
        key: 'draft',
        also: 'comments',
        run: s.drafting.startDraft,
      },
    writes && {
      name: 'Comment on the whole PR',
      group: 'act',
      often: true,
      key: 'comment',
      run: () => review.add(null, 0, 'RIGHT'),
    },
    writes && {
      name: 'Comment on the whole file',
      group: 'act',
      run: () => {
        const path = reading.fileHere();
        if (path) review.add(path, 0, 'RIGHT');
      },
    },
    acts &&
      pr && {
        name: pr.raw.isDraft ? 'Mark ready for review' : merging(pr.raw) ? 'Stop merging' : 'Merge',
        group: 'act',
        often: true,
        key: 'merge',
        run: own.openOwn,
      },
    acts && {
      name: `Fix in ${fixer()}`,
      tool: 'handOff',
      group: 'act',
      key: 'handOff',
      also: 'rex terminal hand',
      run: own.handOff,
    },
    canUpdate &&
      behind && {
        name: `Update the branch from ${behind.base}`,
        group: 'act',
        key: 'update',
        also: 'merge main sync behind',
        run: own.update,
      },
    pr &&
      !writes &&
      pr.raw.state === 'OPEN' && {
        name: 'Comment on the whole PR',
        group: 'act',
        often: true,
        key: 'comment',
        run: () => s.remarks.openSay(),
      },
    acts && {
      name: 'Edit the title, description, labels or reviewers',
      group: 'act',
      key: 'edit',
      also: 'rename request review',
      run: () => own.openEdit(),
    },
    acts && !pr?.raw.isDraft && { name: 'Turn back into a draft', group: 'act', run: own.toDraft },
    acts && { name: 'Close without merging', group: 'act', also: 'abandon', run: own.close },
    canReopen && { name: 'Reopen', group: 'act', key: 'merge', run: own.reopen },
    !!(pr?.reading || (stack && claude.stacks[stack.id])) && {
      name: `${by('read')}'s take`,
      tool: 'take',
      group: 'go',
      key: 'take',
      also: 'opinion think',
      run: () => {
        if (!reading.take || !(s.calm.all || s.shell.facts)) showTake(s);
      },
    },
    pr && {
      name: 'Show the commits',
      tool: 'commits',
      group: 'go',
      also: 'history',
      run: () => {
        s.shell.setFacts(true);
        pane.setCommitsOpen(true);
        s.layout.turn('brief');
        onceDrawn(() => document.querySelector('.commits')?.closest('details')?.scrollIntoView({ block: 'start' }));
      },
    },
    ...(pr ? partsOf(s) : []),
    pr && { name: 'Open on GitHub', tool: 'github', group: 'go', key: 'github', run: s.github },
    pr && { name: 'Mark the file viewed', group: 'act', key: 'viewed', run: reading.viewFile },
    checked.failing.length > 0 && {
      name: pane.log ? 'Close the log' : 'Log of the first failed check',
      group: 'go',
      key: 'log',
      also: 'ci checks error',
      run: checked.firstLog,
    },
    checked.canRerun && {
      name: 'Run failed checks again',
      group: 'act',
      key: 'rerun',
      also: 'ci rerun retry',
      run: checked.rerun,
    },
    reading.canShorten &&
      !pane.commit && {
        name: reading.whole ? 'Show less of the diff' : 'Show the whole diff',
        group: 'act',
        again: true,
        key: 'whole',
        run: reading.flipWhole,
      },
    pr && { name: 'Find in the diff', group: 'go', often: true, key: 'find', also: 'search text', run: pane.openFind },
    view === 'queue' &&
      !!rows.selected && {
        name: 'Snooze, or wake',
        tool: 'snooze',
        group: 'act',
        often: true,
        key: 'snooze',
        also: 'later tomorrow hide remove unsubscribe mute',
        run: s.snooze.askSnooze,
      },
    { name: 'Next place to read', group: 'go', often: true, key: 'nextPlace', run: () => reading.hop(1) },
    { name: 'Previous place to read', tool: 'back', group: 'go', key: 'previousPlace', run: () => reading.hop(-1) },
    { name: 'Next PR', tool: 'steps', group: 'go', often: true, key: 'nextPr', run: () => moves.step(1) },
    { name: 'Previous PR', tool: 'steps', group: 'go', key: 'previousPr', run: () => moves.step(-1) },
    rows.groups.length > 1 && {
      name: 'Show one group of the list',
      group: 'act',
      note: rows.groups.find((g) => g.id === rows.only)?.name?.toLowerCase() ?? 'all',
      also: 'filter only drafts ready waiting reply',
      menu: [
        { name: 'Everything', on: !rows.only && !rows.fitted, run: () => rows.choose(null) },
        ...rows.groups.map((g) => ({
          name: g.name!,
          note: String(g.items.length),
          on: rows.only === g.id,
          run: () => rows.choose(g.id),
        })),
      ],
    },
    {
      name: 'Sort the list',
      group: 'act',
      again: true,
      note: SORTS[sorts[view]].toLowerCase(),
      also: 'order risk unblocks guess updated newest oldest smallest largest groups',
      menu: [
        ...sortsOf(view, rows.known).map(([k, name]) => ({
          name,
          on: sorts[view] === k,
          run: () => sortBy(k),
        })),
        {
          name: 'Keep the groups',
          on: !flats[view],
          line: true,
          run: () => setFlats((o) => ({ ...o, [view]: !o[view] })),
        },
      ],
    },
    {
      name: flats[view] ? 'Put the list in groups' : 'List without groups',
      group: 'act',
      id: 'groups',
      again: true,
      also: 'flat sections',
      run: () => setFlats((o) => ({ ...o, [view]: !o[view] })),
    },
    {
      name: running ? 'Leave focus mode' : 'Start focus mode',
      tool: 'focus',
      group: 'act',
      again: true,
      key: 'focus',
      run: running ? moves.leaveFocus : moves.startFocus,
    },
    !!rows.selected &&
      !s.calm.focused && { name: 'Go to Home', group: 'go', also: 'start overview summary', run: moves.goHome },
    {
      name: 'Sync with GitHub',
      tool: 'sync',
      group: 'act',
      again: true,
      key: 'sync',
      also: 'check now refresh reload',
      run: s.queue.sync,
    },
    { name: 'Show PRs to review', tool: 'views', group: 'go', key: 'queue', run: () => moves.show('queue') },
    { name: 'Show your PRs', tool: 'views', group: 'go', often: true, key: 'mine', run: () => moves.show('mine') },
    {
      name: 'Hide or show descriptions',
      group: 'panel',
      key: 'description',
      run: () => flipDescription(s),
    },
    {
      name: s.calm.all ? 'Show only what you need now' : 'Show everything',
      group: 'panel',
      key: 'everything',
      also: 'calm simple clean less more tools screen pin unpin',
      run: () => s.calm.showAll(!s.calm.all),
    },
    { name: 'Hide or show the list', group: 'panel', key: 'list', run: () => flipList(s) },
    { name: 'Switch light and dark', group: 'setting', also: 'theme', run: look.flip },
    {
      name: 'Settings',
      tool: 'settings',
      group: 'setting',
      key: 'settings',
      also: 'preferences',
      run: moves.openSettings,
    },
    {
      name: 'Help',
      tool: 'keys',
      group: 'go',
      often: true,
      key: 'help',
      also: 'how to guide',
      run: () => sheet.setPanel('help'),
    },
    !s.calm.focused && {
      name: 'Show all keys',
      group: 'go',
      also: 'shortcuts help',
      run: () => sheet.setPanel('keys'),
    },
  ];
  return all.filter((c) => !!c).filter((c) => !s.calm.focused || isOfThis(c));
}

/** Every PR in your lists, for ⌘K. */
export const everyPr = ({ config, queue, rows, moves, goTo }: Sift): Here[] =>
  ([['queue', queue.items] as const, ['mine', queue.mine] as const] as const).flatMap(([v, all]) =>
    all.flatMap((i) =>
      i.prs.map((pr) => ({
        pr,
        said: reviewedNow(pr.raw, config.service),
        go: (spot) => {
          rows.setFocus(null);
          rows.fit(null);
          rows.setView(v);
          rows.setOpen((o) => opening(o, v === 'mine' ? mineGroupOf(pr) : i.group));
          moves.select(pr.key);
          goTo(spot ? { ...spot, key: pr.key } : null);
        },
      })),
    ),
  );
