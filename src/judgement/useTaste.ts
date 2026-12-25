import { useEffect, useRef, useState } from 'react';
import { api, type Suggested, type TastePage } from '../api';
import { useSetting } from '../settings';

const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();

/** The page of what you care about, and the lines Claude suggests for it. */
export function useTaste() {
  const [page, setPage] = useState<TastePage | null>(null);
  const [problem, setProblem] = useState('');
  const [suggested, setSuggested] = useState<Suggested[] | null>(null);
  const [asking, setAsking] = useState(false);
  /** What you turned down, so that it does not come back. */
  const [no, setNo] = useSetting<string[]>('taste.no', []);
  const failed = (e: unknown) => setProblem(String(e));
  useEffect(() => {
    api.tastePage().then(setPage, (e) => setProblem(String(e)));
  }, []);
  // One after the other, so that a slow write never puts an older page back.
  const saving = useRef(Promise.resolve());
  const save = (lines: string[]) => {
    if (!page) return;
    const before = page.lines;
    setPage({ ...page, lines });
    setProblem('');
    saving.current = saving.current.then(() =>
      api.saveTaste(lines).then(
        (kept) => setPage((p) => (p?.lines === lines ? { ...p, lines: kept } : p)),
        (e) => {
          setPage((p) => (p?.lines === lines ? { ...p, lines: before } : p));
          failed(e);
        },
      ),
    );
  };
  const lines = page?.lines ?? [];
  const suggest = () => {
    setAsking(true);
    setProblem('');
    api
      .suggestTaste(no)
      .then((s) => setSuggested(s.lines), failed)
      .finally(() => setAsking(false));
  };
  return {
    page,
    problem,
    asking,
    /** Undefined until you ask. */
    suggested: suggested?.filter((s) => ![...lines, ...no].some(same(s.line))),
    suggest,
    add: (line: string) => line.trim() && save([...lines, line.trim()]),
    change: (at: number, line: string) => save(lines.map((l, i) => (i === at ? line.trim() : l)).filter(Boolean)),
    remove: (at: number) => save(lines.filter((_, i) => i !== at)),
    turnDown: (line: string) => setNo([...no, line]),
  };
}
