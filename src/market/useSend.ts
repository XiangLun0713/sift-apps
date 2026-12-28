import { useEffect, useRef, useState } from 'react';
import { api, type Finding } from '../api';
import type { Sift } from '../app/useSift';
import { fromIssue, type Issue, toIssue } from './issue';
import { folderOf, idOf, type Item, type Raw, readItem } from './item';
import { aboutKind, type Kind, KIND_IDS } from './kinds';
import { PAGE } from './open';
import { itemsNow, type Mine, shelfOf, useStore, viewNow } from './store';

export type Draft = { which: string; line: string; icon: string; about: string };
const EMPTY: Draft = { which: '', line: '', icon: '', about: '' };
/** `write` is the form. `read` shows all that leaves. `wait` is the five seconds and the moment after. */
type Step =
  | { at: 'write'; faults: string[] }
  | { at: 'read' | 'wait'; issue: Issue; name: string; found: Finding[] | null }
  | { at: 'done'; url: string };
const START: Step = { at: 'write', faults: [] };
export type Yours = { key: string; kind: Kind; mine: Mine };

/** The files of an item, from what you filled in. */
export function toRaw({ kind, mine }: Yours, { line, icon, about }: Draft, owner: string): Raw {
  const drawn = icon.trim().startsWith('<');
  const said = { name: mine.name, line: line.trim(), owner, ...(drawn ? {} : { icon: icon.trim() }) };
  return {
    kind,
    folder: folderOf(mine.name),
    files: {
      'item.json': `${JSON.stringify(said, null, 2)}\n`,
      ...(drawn ? { 'icon.svg': `${icon.trim()}\n` } : {}),
      'about.md': `${about.trim()}\n`,
      [aboutKind(kind).file]: `${mine.text.trim()}\n`,
    },
  };
}
/** What is wrong with it, so that you hear of it here and not in public. */
export function faultsOf(raw: Raw, items: Item[], me: string): string[] {
  const { item, faults } = readItem(raw);
  if (!item) return faults;
  const there = items.find((i) => idOf(i) === idOf(item));
  if (there && there.owner.toLowerCase() !== me.toLowerCase())
    return [`${there.owner} has one with this name in the marketplace. Give yours another name first`];
  return fromIssue(toIssue(raw), me).faults;
}

export type SendState = ReturnType<typeof useSend>;
/** Sending something of yours in. Rust decides whether it may leave, and looks at the last text once more. */
export function useSend({ queue, rows, notices, chosen, onConfig }: Sift) {
  useStore();
  const { say, outbox } = notices;
  const [locked, setLocked] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [step, setStep] = useState<Step>(START);
  const here = rows.selected === PAGE;
  useEffect(() => {
    if (here)
      api.maySend().then(
        (may) => setLocked(may.locked),
        // What cannot be asked is not allowed. Rust says why when it is tried.
        () => setLocked(true),
      );
  }, [here]);

  const me = queue.me;
  const yours: Yours[] = KIND_IDS.flatMap((kind) =>
    (shelfOf(kind)?.yours ?? []).map((mine) => ({ key: `${kind}/${mine.id}`, kind, mine })),
  );
  const picked = yours.find((y) => y.key === draft.which) ?? null;
  const turn = useRef(0);
  const on = chosen.send && !locked;
  return {
    locked,
    on,
    turnOn: (send: boolean) => void onConfig({ ...chosen, send }).catch(say),
    open: viewNow().send && on,
    yours,
    picked,
    draft,
    change: (next: Partial<Draft>) => {
      setDraft((o) => ({ ...o, ...next }));
      setStep(START);
    },
    step,
    /** Shows all of the text. What would keep it here is looked for meanwhile. */
    read: () => {
      if (!picked) return;
      const raw = toRaw(picked, draft, me);
      const faults = faultsOf(raw, itemsNow(), me);
      if (faults.length) return setStep({ at: 'write', faults });
      const mine = ++turn.current;
      const next = { at: 'read' as const, issue: toIssue(raw), name: picked.mine.name };
      setStep({ ...next, found: null });
      const { title, body } = next.issue;
      api.lookOver(title, body).then(
        (found) => mine === turn.current && setStep((o) => (o.at === 'read' ? { ...next, found } : o)),
        (e) => mine === turn.current && setStep({ at: 'write', faults: [String(e)] }),
      );
    },
    back: () => {
      turn.current++;
      setStep(START);
    },
    send: () => {
      if (step.at !== 'read' || step.found?.length !== 0) return;
      const { issue, name } = step;
      setStep({ ...step, at: 'wait' });
      outbox.queue({
        label: `Sending in ${name}`,
        back: () => setStep(step),
        send: async () => {
          const url = await api.sendIn(issue.title, issue.body);
          setStep({ at: 'done', url });
          setDraft(EMPTY);
          say(`${name} is sent in`);
        },
      });
    },
  };
}
