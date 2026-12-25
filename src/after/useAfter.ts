import { useEffect, useState } from 'react';
import { api, type Merged } from '../api';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { called } from '../model';
import { keep } from '../same';
import { rowOf } from '../shell/slots';
import { keyOfMerged, revertOf } from './words';

type Text = ReturnType<typeof revertOf>;
export type After = ReturnType<typeof useAfter>;
/** Your merged PRs until the branch is green, and the revert you are writing. */
export function useAfter({ queue, rows, moves, sheet, notices }: Sift) {
  const { checked } = queue;
  const { say, outbox } = notices;
  const [all, setAll] = useState<Merged[]>([]);
  const [writing, setWriting] = useState('');
  /** What you wrote for each, so that nothing is lost when you undo it or GitHub refuses. */
  const [texts, setTexts] = useState<Record<string, Text>>({});
  /** Reverts that are on their way. */
  const [sending, setSending] = useState<string[]>([]);
  const load = () => api.mergedPrs().then((next) => setAll((old) => keep(old, next)), say);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- every news from GitHub can be about a merge
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- every news from GitHub can be about a merge
  }, [checked]);

  const canRevert = (m: Merged) => !m.revert && !sending.includes(keyOfMerged(m));
  return {
    all,
    of: (key: string | undefined) => all.find((m) => keyOfMerged(m) === key),
    writing: all.find((m) => keyOfMerged(m) === writing),
    textOf: (m: Merged) => texts[keyOfMerged(m)] ?? revertOf(m),
    type: (m: Merged, change: Partial<Text>) =>
      setTexts((o) => ({ ...o, [keyOfMerged(m)]: { ...(o[keyOfMerged(m)] ?? revertOf(m)), ...change } })),
    canRevert,
    write: (m: Merged) => {
      if (!canRevert(m)) return;
      setWriting(keyOfMerged(m));
      sheet.setPanel(sheetOf('after'));
    },
    send: (m: Merged, text: Text) => {
      const key = keyOfMerged(m);
      if (!canRevert(m) || !text.title.trim()) return;
      sheet.setPanel(null);
      setSending((o) => [...o, key]);
      const back = () => setSending((o) => o.filter((k) => k !== key));
      outbox.queue({
        label: `Opening a revert of ${called(key)}`,
        back,
        send: () =>
          api.revert(m.pr, m.commit, text.title, text.body).then(async (n) => {
            say(`Opened #${n}`);
            await load();
            back();
            api.checkNow().catch(say);
          }),
      });
    },
    stop: (m: Merged) => {
      if (rows.selected === rowOf('after', keyOfMerged(m))) rows.setSelected(null);
      api.stopFollowing(m.pr).then(load, say);
    },
    go: (m: Merged) => {
      rows.setView('mine');
      moves.select(rowOf('after', keyOfMerged(m)));
    },
  };
}
