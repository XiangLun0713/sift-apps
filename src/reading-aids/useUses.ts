import { useMemo, useState } from 'react';
import { api, type Found, refOf } from '../api';
import type { Notices } from '../app/useNotices';
import type { Rows } from '../app/useRows';
import { onceDrawn } from '../app/useScroll';
import { fileKey } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { SectionState } from '../shell/slots';
import { isThere } from '../shell/useParts';
import type { Shell } from '../shell/useShell';
import { namesOf, WORD } from './names';
import { textOf } from './rows';
import type { Trail } from './useTrail';

/** Null is code that is not on this Mac. */
type Answer = { found?: Found | null; error?: string };
const NONE: string[] = [];
export const USES = 'reading-aids/uses';
function stateOf(answer: Answer | undefined, getting: boolean, uses: number): SectionState | undefined {
  if (getting) return 'loading';
  if (answer?.error) return 'failed';
  return answer?.found && !uses ? 'empty' : undefined;
}

export type UsesState = ReturnType<typeof useUses>;
/** Who else uses the names that a PR changes, by name, from the code on this Mac. */
export function useUses({ parts }: Shell, { pr }: Rows, { show }: LayoutState, { row }: Trail, notices: Notices) {
  const { say } = notices;
  const off = parts.isOff(USES);
  const [picked, setPicked] = useState<{ pr: string; name: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  /** The versions of PRs whose code is on its way, and since when. */
  const [getting, setGetting] = useState<Record<string, number>>({});
  const names = useMemo(() => (pr?.files && !off ? namesOf(pr.files) : NONE), [pr?.files, off]);
  const code = pr ? fileKey(pr.raw) : '';
  const name = picked && picked.pr === pr?.key ? picked.name : names[0];
  const answer = answers[`${code} ${name}`];
  const inPr = useMemo(() => new Set(pr?.files?.map((f) => f.path)), [pr?.files]);
  const outside = answer?.found?.uses.filter((u) => !inPr.has(u.path)) ?? [];
  const inside = answer?.found && !answer.found.from ? answer.found.uses.filter((u) => inPr.has(u.path)) : [];

  const ask = (what: string) => {
    if (!pr) return;
    const { headRefOid, baseRefName } = pr.raw;
    const put = (a: Answer) => setAnswers((o) => ({ ...o, [`${code} ${what}`]: a }));
    api.whoUses(refOf(pr.raw), headRefOid, baseRefName, what).then(
      (found) => put({ found }),
      (e) => put({ error: String(e) }),
    );
  };
  const pick = (what: string) => {
    if (pr) setPicked({ pr: pr.key, name: what });
  };
  /** Opens the section at a name, with the cursor on it. */
  const open = (what: string) => {
    pick(what);
    show(USES);
    onceDrawn(() => document.querySelector<HTMLElement>('.nms [aria-pressed=true]')?.focus());
  };
  /** The word you marked, or else a name on the line you are on, or else the one that was shown last. */
  const inspect = () => {
    if (!isThere(parts, notices, USES)) return;
    const marked = String(getSelection() ?? '').trim();
    const words = marked.split(WORD);
    if (words.length === 3 && !words[0] && !words[2]) return open(marked);
    const on = row();
    const here = on && [textOf(on), textOf(on, 'old')].join(' ').split(WORD);
    const what = here?.find((w) => names.includes(w)) ?? name;
    if (what) open(what);
    else say('This PR changes no names. Mark a word in the code first.');
  };
  const getCode = () => {
    if (!pr) return;
    setGetting((o) => ({ ...o, [code]: Date.now() }));
    api
      .getCode(pr.raw)
      .then(() => setAnswers((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(`${code} `)))))
      .catch((e) => say(`The code did not come. ${e}`))
      .finally(() => setGetting(({ [code]: _, ...rest }) => rest));
  };
  return {
    names,
    name,
    answer,
    outside,
    inside,
    count: answer?.found ? `${outside.length}${answer.found.more ? '+' : ''}` : undefined,
    state: stateOf(answer, !!getting[code], outside.length + inside.length),
    getting: getting[code],
    ask,
    pick,
    show: open,
    inspect,
    getCode,
  };
}
