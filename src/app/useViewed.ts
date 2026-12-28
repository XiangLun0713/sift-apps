import { type Dispatch, type SetStateAction, useCallback, useEffect, useRef, useState } from 'react';
import { api, refOf } from '../api';
import type { Pr } from '../model';
import { keep } from '../same';

type Marks = Record<string, boolean>;
/** The files you ticked as viewed, the same as on GitHub. */
export function useViewed(pr: Pr | undefined, say: (m: unknown) => void, setFolds: Dispatch<SetStateAction<Marks>>) {
  const [viewed, setViewed] = useState<Marks>({});
  /** GitHub's name for each PR, known once it has said which files you viewed. */
  const ghIds = useRef<Record<string, string>>({});
  const touched = useRef(new Set<string>());
  const seenFor = pr && `${pr.key}@${pr.raw.headRefOid}`;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- asked once for each version, not for every news about the PR
    if (!pr || !seenFor) return;
    const { key, raw } = pr;
    const t = setTimeout(
      () =>
        api.viewed(refOf(raw)).then(
          ({ id, paths }) => {
            ghIds.current[key] = id;
            // What you just ticked here is newer than this answer.
            setViewed((old) =>
              keep(old, {
                ...Object.fromEntries(
                  Object.entries(old).filter(
                    ([k]) => !k.startsWith(`${key}|`) || touched.current.has(`${seenFor}|${k}`),
                  ),
                ),
                ...Object.fromEntries(
                  paths
                    .map((p) => `${key}|${p}`)
                    .filter((k) => !touched.current.has(`${seenFor}|${k}`))
                    .map((k) => [k, true]),
                ),
              }),
            );
          },
          () => {},
        ),
      200,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [seenFor]);
  const view = (path: string) => {
    if (!pr) return;
    const k = `${pr.key}|${path}`;
    const id = ghIds.current[pr.key];
    // Marks made on an older version of the code no longer count.
    touched.current.add(`${seenFor}|${k}`);
    if (id)
      api.setViewed(refOf(pr.raw), id, path, !viewed[k]).catch((e) => {
        setViewed((old) => ({ ...old, [k]: !!viewed[k] }));
        say(`GitHub did not take the mark. ${e}`);
      });
    setViewed((old) => ({ ...old, [k]: !old[k] }));
    setFolds((old) => ({ ...old, [k]: !viewed[k] }));
  };
  const latest = useRef(view);
  latest.current = view;
  // Never changes, because every file draws again for a new one.
  const onViewed = useCallback((path: string) => latest.current(path), []);
  return { viewed, onViewed };
}
