import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { codeOn, spanOf } from '../several/span';
import type { More, Note, Side } from '../talk';
import { type Files, type Laid, rowKey, type Target, targetOf } from './rows';

type Placed = { id: string; layer: number };
/** Your comments on the whole stack. Each is in the draft of the PR it is about, so it is there too when you open that PR. */
export function useNotes(
  { drafts, notices, pane }: Sift,
  prs: Pr[],
  files: Files,
  laid: Laid | undefined,
  behind: boolean[],
  /** What you just said about each. Its comments are on their way with it. */
  sent: boolean[],
  open: (file: string) => void,
) {
  const { say } = notices;
  const mine = prs.map((p, n) => (sent[n] ? [] : (drafts.drafts[p.key]?.notes ?? [])).filter((n) => !n.by || n.keep));
  const layerOf = (id: string) => mine.findIndex((all) => all.some((n) => n.id === id));
  const change = (id: string, f: (notes: Note[]) => Note[]) => {
    const p = prs[layerOf(id)];
    if (p) drafts.change(p.key, (d) => ({ ...d, notes: f(d.notes) }), p.raw.headRefOid);
  };
  /** Why this PR takes no comment from you now. */
  const refuses = (layer: number) => {
    const p = prs[layer];
    if (!p) return 'Sift does not know which PR this is';
    const draft = drafts.drafts[p.key];
    if (p.own) return `#${p.n} is your own PR. Open it to say something there.`;
    if (sent[layer]) return `You just answered #${p.n}. Undo that to add to it, or go on in the PR on GitHub.`;
    if (behind[layer]) return `The author pushed to #${p.n}. Sift reads the new code first.`;
    if (draft?.commit && draft.commit !== p.raw.headRefOid)
      return `The author pushed to #${p.n} after your draft. Open it to check the draft first.`;
    return '';
  };
  /** The answer is the id of the comment that is there now, if this PR takes one. */
  const put = (t: Target | { layer: number; path: null }, text = ''): string | undefined => {
    const why = refuses(t.layer);
    if (why) return void say(why);
    const p = prs[t.layer]!;
    const at =
      t.path === null
        ? { path: null, line: 0, side: 'RIGHT' as const }
        : { path: t.path, side: t.side, line: t.line, ...(t.from < t.line ? { start: t.from } : {}) };
    const there = mine[t.layer]!.find(
      (n) =>
        n.path === at.path &&
        n.line === at.line &&
        n.side === at.side &&
        n.start === ('start' in at ? at.start : undefined),
    );
    if (there) {
      document.querySelector<HTMLTextAreaElement>(`#${there.id} textarea`)?.focus();
      return there.id;
    }
    const id = `note${Date.now().toString(36)}`;
    drafts.change(p.key, (d) => ({ ...d, notes: [...d.notes, { ...at, id, tag: null, text }] }), p.raw.headRefOid);
    pane.setStop(id);
    return id;
  };
  /** Which row each comment stands under, by file. One whose line does not show is named above the code. */
  const { under, above } = useMemo(() => {
    const under: Record<string, Record<string, Placed[]>> = {};
    const above: Placed[] = [];
    mine.forEach((all, layer) => {
      for (const { id, path, side, line } of all) {
        const at = path && line ? laid?.rows.get(rowKey(layer, path, side, line)) : undefined;
        if (at) ((under[at.file] ??= {})[at.row] ??= []).push({ id, layer });
        else above.push({ id, layer });
      }
    });
    return { under, above };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words of a comment do not move it
  }, [laid, JSON.stringify(mine.map((all) => all.map(({ id, path, side, line }) => [id, path, side, line])))]);
  return {
    all: mine.flat(),
    of: (layer: number) => mine[layer] ?? [],
    under,
    above,
    /** On a line of one PR, such as one that a later PR changes again. */
    put,
    /** On lines of one PR as it is by itself. Line 0 is the whole file. */
    addIn: (layer: number, path: string, line: number, side: Side, { from = line, text }: More = {}) => {
      const patch = files[layer]?.find((f) => f.path === path)?.patch;
      const on: { line: number; start?: number } = patch && line ? spanOf(patch, side, from, line) : { line };
      return put({ layer, path, side, from: on.start ?? on.line, line: on.line }, text);
    },
    /** On lines of the whole. `piece` is the name of the code they are in. */
    add: (piece: string | null, line: number, side: Side, { from = line, text }: More = {}) => {
      const f = [...(laid?.files ?? []), ...(laid?.undone ?? [])].find((x) => x.pieces.some((p) => p.id === piece));
      const code = f?.pieces.find((p) => p.id === piece);
      const target = code && targetOf(code.piece, files, side, from, line);
      if (!f || !target) return say('GitHub takes no comment on this line');
      open(f.id);
      put(target, text);
    },
    edit: (id: string, c: Partial<Note>) => change(id, (all) => all.map((n) => (n.id === id ? { ...n, ...c } : n))),
    remove: (id: string) => change(id, (all) => all.filter((n) => n.id !== id)),
    codeOf: (n: Note) => {
      const patch = n.side === 'RIGHT' && n.line && files[layerOf(n.id)]?.find((f) => f.path === n.path)?.patch;
      return patch ? codeOn(patch, n) : null;
    },
  };
}
