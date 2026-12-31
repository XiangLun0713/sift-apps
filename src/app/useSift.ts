import { aiOf, applyAi, asks, whoDoes } from '../ai/services';
import type { StoredDrafts } from '../api';
import { useCalm } from '../calm/useCalm';
import { useClashes } from '../clash/useClashes';
import type { Config } from '../config';
import { useCritical } from '../critical/useCritical';
import { useFirst } from '../critical/useFirst';
import { useEnding } from '../ending/useEnding';
import { useHome } from '../home/useHome';
import { useGuess } from '../judgement/useGuess';
import { useScripts } from '../judgement/useScripts';
import { useScriptStop } from '../judgement/useScriptStop';
import { useWhy } from '../links/useWhy';
import { useCodeMap } from '../map/useCodeMap';
import { useNews } from '../news/useNews';
import { useNext } from '../own/useNext';
import { useLayout } from '../panels/useLayout';
import { useAnswers } from '../questions/useAnswers';
import { useQuestions } from '../questions/useQuestions';
import { useAhead } from '../quiet/useAhead';
import { useToLine } from '../reading-aids/goLine';
import { useGuards } from '../reading-aids/useGuards';
import { useStop } from '../reading-aids/useStop';
import { useTrail } from '../reading-aids/useTrail';
import { useUses } from '../reading-aids/useUses';
import { useLine } from '../search/useLine';
import { useHold } from '../shell/useHold';
import { useShell } from '../shell/useShell';
import { useSpaces } from '../spaces/useSpaces';
import { TERMINAL } from '../terminal/place';
import { inTheMiddle } from '../update/open';
import { useUpdates } from '../update/useUpdates';
import { useChecked } from './useChecked';
import { useClaude } from './useClaude';
import { useDrafting } from './useDrafting';
import { useDrafts } from './useDrafts';
import { useLinks } from './useLinks';
import { useLook } from './useLook';
import { useMoves } from './useMoves';
import { useNotices } from './useNotices';
import { useOwn } from './useOwn';
import { usePane } from './usePane';
import { usePanel } from './usePanel';
import { useQueue } from './useQueue';
import { useQuiet } from './useQuiet';
import { useReading } from './useReading';
import { useRemarks } from './useRemarks';
import { useReview } from './useReview';
import { useRows } from './useRows';
import { useScroll } from './useScroll';
import { useSnooze } from './useSnooze';
import { useThreads } from './useThreads';

export type Sift = ReturnType<typeof useSift>;
type Choices = { config: Config; chosen: Config; onConfig(next: Config): Promise<void> };
/** All of Sift's state, one part for each job. A part may only use the ones above it. */
export function useSift(choices: Choices, stored: StoredDrafts) {
  const { config } = choices;
  // While drawing, not after it, so every name drawn below this is the one you chose.
  applyAi(aiOf(config));
  const look = useLook();
  const shell = useShell();
  const notices = useNotices();
  const sheet = usePanel();
  const guards = useGuards();
  const scripts = useScripts();
  const queue = useQueue(config, notices, guards, scripts);
  const clashes = useClashes(queue, notices);
  const guess = useGuess(queue, notices);
  const rows = useRows(queue, guess);
  const home = useHome(queue, rows);
  const ending = useEnding();
  const news = useNews(rows.selected);
  const remarks = useRemarks(queue, rows, notices);
  const calm = useCalm(shell, !!rows.running);
  const layout = useLayout(
    rows,
    shell,
    remarks,
    notices,
    look.text,
    config.terminal ? [] : [TERMINAL],
    calm.beta && !calm.all && (!!rows.pr || (calm.beside && !!rows.stack)),
  );
  const reader = whoDoes(aiOf(config), 'read') ?? '';
  const reads = asks(config, 'read');
  const claude = useClaude(reads, reader, queue, rows);
  const drafts = useDrafts(stored, notices);
  const scroll = useScroll();
  const pane = usePane(rows, layout, notices, sheet, scroll);
  const trail = useTrail(rows, pane, scroll);
  const checked = useChecked(queue, rows, pane, notices);
  const own = useOwn(queue, rows, checked, sheet, notices);
  const questions = useQuestions(reads, reader, queue, rows, drafts, scroll);
  const first = useFirst();
  const reading = useReading(queue, rows, layout, drafts, questions, pane, scroll, trail, notices, first, calm);
  const threads = useThreads(queue, rows, reading, own, remarks, notices);
  const moves = useMoves(
    queue,
    rows,
    home,
    shell,
    layout,
    calm,
    scroll,
    pane,
    trail,
    reading,
    remarks,
    threads,
    sheet,
    notices,
  );
  const next = useNext(queue, rows, own, checked, remarks, threads, moves, sheet, notices);
  const map = useCodeMap(rows, reading, notices);
  useAhead(rows);
  const uses = useUses(shell, rows, layout, trail, notices);
  const review = useReview(
    config,
    queue,
    rows,
    layout,
    drafts,
    pane,
    questions,
    reading,
    own,
    moves,
    sheet,
    notices,
    guess,
    ending,
  );
  const reviewing = useQuiet(notices, review.writes, queue.ready && (!!rows.selected || home.on));
  const critical = useCritical(config, first, rows, questions.stops, review, reading, pane);
  const toLine = useToLine(rows, pane, reading, trail, scroll);
  const goTo = useLine(rows, toLine, notices);
  const stop = useStop(rows, guards, toLine, notices);
  const scriptStop = useScriptStop(rows, review.draft, scripts, toLine, notices);
  const answers = useAnswers(questions, pane, reading, review, notices);
  const stopped = () => stop() || scriptStop();
  const hold = useHold(rows, layout, review, answers, reading, stopped, critical, sheet, notices);
  const drafting = useDrafting(asks(config, 'review'), queue, rows, drafts, review, notices);
  const snooze = useSnooze(queue, rows, moves, sheet, notices);
  useLinks(config, moves, notices);
  const why = useWhy(rows, sheet, notices);
  const spaces = useSpaces(choices, notices, sheet);
  const open = inTheMiddle({
    undo: notices.outbox.label,
    leaving: notices.outbox.leaving,
    reply: threads.reply,
    draft: review.draft,
    // ⌘K is where you can ask for it.
    sheet: sheet.panel !== null && sheet.panel !== 'search',
  });
  const updates = useUpdates(open, moves, notices);
  return {
    ...choices,
    look,
    shell,
    notices,
    sheet,
    guards,
    scripts,
    queue,
    clashes,
    guess,
    rows,
    home,
    ending,
    reviewing,
    news,
    layout,
    calm,
    claude,
    drafts,
    scroll,
    pane,
    trail,
    checked,
    own,
    next,
    questions,
    reading,
    remarks,
    threads,
    moves,
    uses,
    map,
    goTo,
    toLine,
    review,
    critical,
    answers,
    hold,
    drafting,
    snooze,
    github: why.github,
    why,
    spaces,
    updates,
  };
}
