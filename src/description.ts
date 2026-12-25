import { useEffect, useState } from 'react';
import { api, refOf } from './api';
import { keyOf, type RawPr } from './model';

type Kept = { html: string; at: number; version: string };
const kept = new Map<string, Kept>();
const asking = new Map<string, Promise<void>>();
/** GitHub signs image and video links for five minutes. */
const FRESH = 4 * 60_000;
/** The same text with newly signed links is not a change worth redrawing while the old links still work. */
export const withoutSignatures = (html: string) => html.replace(/\?jwt=[^"&]*/g, '');

export function fetchDescription(raw: RawPr): Promise<void> {
  const key = keyOf(raw);
  const have = kept.get(key);
  if (have?.version === raw.updatedAt && Date.now() - have.at < FRESH) return Promise.resolve();
  const running = asking.get(key);
  if (running) return running;
  const ask = api
    .description(refOf(raw))
    .then((html) => {
      const same = have && have.at > Date.now() - FRESH && withoutSignatures(have.html) === withoutSignatures(html);
      kept.set(key, { html: same ? have.html : html, at: same ? have.at : Date.now(), version: raw.updatedAt });
    })
    .finally(() => asking.delete(key));
  asking.set(key, ask);
  return ask;
}

/** What is known shows at once. A newer text, or links that ran out, replace it when they arrive. */
export function useDescription(raw: RawPr) {
  const key = keyOf(raw);
  const [html, setHtml] = useState(() => kept.get(key)?.html);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const show = () => live && setHtml(kept.get(key)?.html);
    // After a restart, the stored text comes first.
    if (!kept.has(key))
      // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- other news about the PR leaves its text as it was
      api.knownDescription(refOf(raw)).then(
        (h) => {
          if (h && live && !kept.has(key)) setHtml(h);
        },
        () => {},
      );
    fetchDescription(raw).then(show, (e) => live && setError(String(e)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [key, raw.updatedAt]);
  return { html, error };
}
