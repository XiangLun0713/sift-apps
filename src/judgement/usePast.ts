import { useEffect, useState } from 'react';
import { api } from '../api';
import { type ChangedFile, nameOf } from '../model';
import { findIn, type Script } from './script';

/** One PR that Sift still has, open or closed. */
export type PastPr = { key: string; repo: string; files: ChangedFile[] };
export type Past = { all: PastPr[]; ready: boolean; error: string };

/** The PRs of about the last month, to try a script on. They are let go when this leaves the screen. */
export function usePast(): Past {
  const [past, setPast] = useState<Past>({ all: [], ready: false, error: '' });
  useEffect(() => {
    let live = true;
    const load = async () => {
      const all: PastPr[] = [];
      const rest = await api.pastPrs();
      const next = async () => {
        for (let p = rest.pop(); p && live; p = rest.pop()) {
          const { owner, repo, number, commit } = p;
          const text = await api.pastFiles({ owner, repo, number }, commit);
          if (text) all.push({ key: nameOf(owner, repo, number), repo: `${owner}/${repo}`, files: JSON.parse(text) });
        }
      };
      await Promise.all(Array.from({ length: 6 }, next));
      if (live) setPast({ all, ready: true, error: '' });
    };
    load().catch((e) => live && setPast({ all: [], ready: false, error: String(e) }));
    return () => {
      live = false;
    };
  }, []);
  return past;
}

export type Trial = { tried: number; hits: { key: string; lines: number }[] };
/** What a script would have found. The PRs of other repositories are not counted, because it never looks there. */
export function tryOn(script: Script, past: PastPr[], except?: string): Trial {
  const here = past.filter((p) => p.key !== except && (!script.repo || script.repo === p.repo));
  const hits = here.flatMap((p) => {
    const lines = findIn(script, p.repo, p.files).length;
    return lines ? [{ key: p.key, lines }] : [];
  });
  return { tried: here.length, hits: hits.sort((a, b) => b.lines - a.lines || a.key.localeCompare(b.key)) };
}
