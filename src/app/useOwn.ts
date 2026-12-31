import { useEffect, useRef, useState } from 'react';
import { fixer } from '../ai/services';
import { api, type Behind, type Plan, refOf } from '../api';
import { blockers } from '../groups';
import { keyLabel } from '../keys';
import { called, fileKey, keyOf, type RawPr } from '../model';
import { repoOf } from '../reading-aids/guard';
import { keep } from '../same';
import type { Checked } from './useChecked';
import type { Notices } from './useNotices';
import type { PanelState } from './usePanel';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';

export type Own = ReturnType<typeof useOwn>;
type Change = Parameters<typeof api.editSave> extends [unknown, ...infer Rest] ? Rest : never;
/** Your own PRs: merging, updating, closing, editing and handing over. */
export function useOwn(
  { checked: refreshed, me, guest, setGuest }: QueueState,
  { pr, selected, setSelected }: Rows,
  { failing }: Checked,
  { setPanel }: PanelState,
  { say, setProblem, outbox }: Notices,
) {
  /** What you just did to a PR of yours, until GitHub shows it. */
  const [acted, setActed] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<{ key: string; plan?: Plan; error: string; method: string }>();
  const own = pr?.author === me;
  const acts = !!pr && own && pr.raw.state === 'OPEN' && !acted[pr.key];
  const canReopen = !!pr && own && pr.raw.state === 'CLOSED' && !acted[pr.key];
  const at = useRef(selected);
  at.current = selected;

  const openOwn = () => {
    if (!pr || !acts) return;
    const { key, raw } = pr;
    setPanel('own');
    setPlan({ key, error: '', method: '' });
    if (raw.isDraft) return;
    const put = (p: Partial<NonNullable<typeof plan>>) => setPlan((o) => (o?.key === key ? { ...o, ...p } : o));
    api.mergePlan(refOf(raw)).then(
      (p) => put({ plan: p, method: p.methods[0] ?? '' }),
      (e) => put({ error: String(e) }),
    );
  };
  /** Whether you came to ask someone, so that the cursor starts there. */
  const [asking, setAsking] = useState(false);
  const openEdit = (ask = false) => {
    if (!acts) return;
    setAsking(ask);
    setPanel('edit');
  };
  /** Shows the result at once, and sends it when the time to undo is over. */
  const act = (raw: RawPr, label: string, after: string, send: () => Promise<void>, gone = false) => {
    const key = keyOf(raw);
    const drop = () => setActed(({ [key]: _, ...rest }) => rest);
    setPanel(null);
    setProblem('');
    setActed((o) => ({ ...o, [key]: after }));
    outbox.queue({
      label: `${label} ${called(key)}`,
      back: drop,
      send: () =>
        send().then(() => {
          const again =
            guest && keyOf(guest) === key
              ? api.one(refOf(raw)).then(
                  (r) => {
                    if (r) setGuest((o) => (o && keyOf(o) === key ? r : o));
                  },
                  () => {},
                )
              : null;
          void Promise.all([api.checkNow().catch(say), again]).finally(() => {
            drop();
            if (gone && !again && at.current === key) setSelected(null);
          });
        }),
    });
  };
  const confirmOwn = () => {
    if (!pr || !acts) return;
    const { raw } = pr;
    if (raw.isDraft) return act(raw, 'Marking ready', 'Ready for review', () => api.setDraft(refOf(raw), false));
    const p = plan?.key === pr.key ? plan.plan : undefined;
    if (!p || p.way === 'no') return;
    const [label, after] = {
      direct: ['Merging', 'Merged'],
      queue: ['Queueing', 'In the merge queue'],
      auto: ['Setting to merge when ready', 'Merges when ready'],
      stop: ['Taking out', 'Taken out'],
    }[p.way] as [string, string];
    act(
      raw,
      label,
      after,
      () => api.merge(refOf(raw), p.way, plan!.method, raw.headRefOid, p.under),
      p.way === 'direct',
    );
  };
  const toDraft = () => {
    if (pr && acts) act(pr.raw, 'Turning into a draft', 'Back in draft', () => api.setDraft(refOf(pr.raw), true));
  };
  const close = () => {
    if (pr && acts) act(pr.raw, 'Closing', 'Closed', () => api.setOpen(refOf(pr.raw), false), true);
  };
  const reopen = () => {
    if (pr && canReopen) act(pr.raw, 'Reopening', 'Open again', () => api.setOpen(refOf(pr.raw), true));
  };
  const save = (...change: Change) => {
    if (pr)
      act(pr.raw, 'Saving', 'Saved', () =>
        api.editSave(refOf(pr.raw), ...change).then((warning) => {
          if (warning) setProblem(warning);
        }),
      );
  };

  /** How far your PRs are behind, by commit. */
  const [behinds, setBehinds] = useState<Record<string, Behind>>({});
  const mineOpen = acts ? pr.raw : undefined;
  const mineId = mineOpen && fileKey(mineOpen);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- every news from GitHub can mean that the target branch moved
    if (!mineOpen) return;
    const id = fileKey(mineOpen);
    const t = setTimeout(
      () =>
        api.behind(refOf(mineOpen), mineOpen.headRefName).then(
          (b) => setBehinds((o) => keep(o, { ...o, [id]: b })),
          () => {},
        ),
      200,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [mineId, refreshed]);
  const behind = mineId ? behinds[mineId] : undefined;
  const canUpdate = !!behind?.can && behind.commits > 0;
  const update = () => {
    if (!mineOpen || !behind) return;
    if (!canUpdate)
      return say(
        behind.commits
          ? `GitHub cannot update it, because the changes conflict. ${keyLabel('handOff')} opens ${fixer()}.`
          : `It already has everything from ${behind.base}`,
      );
    act(mineOpen, `Merging ${behind.base} into`, `Updated from ${behind.base}`, () =>
      api.updateBranch(refOf(mineOpen), mineOpen.headRefName, mineOpen.headRefOid),
    );
  };
  /** Why a hand-over did not start. The feature `places` says it, because it knows whether you can mend it there. */
  const [unopened, setUnopened] = useState<{ repo: string; why: string }>();
  const handing = useRef(false);
  const handOff = () => {
    if (!pr || !acts || handing.current) return;
    handing.current = true;
    say(`Opening ${fixer()}`);
    api
      .handOff(
        refOf(pr.raw),
        blockers(pr).map((b) =>
          b === 'CI is failing' && failing.length ? `CI is failing: ${failing.map((c) => c.name).join(', ')}` : b,
        ),
      )
      .then(
        (where) => say(`Opened in ${where}`),
        (e) => setUnopened({ repo: repoOf(pr), why: `${fixer()} did not open. ${e}` }),
      )
      .finally(() =>
        setTimeout(() => {
          handing.current = false;
        }, 2000),
      );
  };
  return {
    unopened,
    own,
    acted,
    acts,
    canReopen,
    plan: plan?.key === pr?.key ? plan : undefined,
    onMethod: (method: string) => setPlan((o) => o && { ...o, method }),
    openOwn,
    openEdit,
    asking,
    confirmOwn,
    toDraft,
    close,
    reopen,
    save,
    behind,
    canUpdate,
    update,
    handOff,
  };
}
