import { api, type StoredDrafts } from '../api';
import type { Config } from '../config';
import { useLayout } from '../panels/useLayout';
import { useHold } from '../shell/useHold';
import { useShell } from '../shell/useShell';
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
import { useReading } from './useReading';
import { useRemarks } from './useRemarks';
import { useReview } from './useReview';
import { useRows } from './useRows';
import { useScroll } from './useScroll';
import { useSnooze } from './useSnooze';
import { useThreads } from './useThreads';

export type Sift = ReturnType<typeof useSift>;
/** All of Sift's state, one part for each job. A part may only use the ones above it. */
export function useSift(config: Config, onConfig: (next: Config) => Promise<void>, stored: StoredDrafts) {
  const ai = config.reading !== 'off';
  const look = useLook();
  const shell = useShell();
  const notices = useNotices();
  const sheet = usePanel();
  const queue = useQueue(config, notices);
  const rows = useRows(queue);
  const layout = useLayout(rows);
  const claude = useClaude(ai, queue, rows);
  const drafts = useDrafts(stored, notices);
  const scroll = useScroll();
  const pane = usePane(rows, layout, notices, sheet, scroll);
  const checked = useChecked(queue, rows, pane, notices);
  const own = useOwn(queue, rows, checked, sheet, notices);
  const reading = useReading(queue, rows, layout, drafts, pane, scroll, notices);
  const remarks = useRemarks(queue, rows, notices);
  const threads = useThreads(queue, rows, reading, own, remarks, notices);
  const moves = useMoves(queue, rows, shell, pane, reading, remarks, threads, sheet, notices);
  const review = useReview(config, queue, rows, layout, drafts, pane, reading, own, moves, sheet, notices);
  const hold = useHold(rows, layout, review, sheet, notices);
  const drafting = useDrafting(ai, queue, rows, drafts, review, notices);
  const snooze = useSnooze(queue, rows, moves, sheet, notices);
  useLinks(notices.say);
  const github = () => {
    if (rows.pr) api.browse(rows.pr.raw.url).catch(notices.say);
  };
  return {
    config,
    onConfig,
    look,
    shell,
    notices,
    sheet,
    queue,
    rows,
    layout,
    claude,
    drafts,
    scroll,
    pane,
    checked,
    own,
    reading,
    remarks,
    threads,
    moves,
    review,
    hold,
    drafting,
    snooze,
    github,
  };
}
