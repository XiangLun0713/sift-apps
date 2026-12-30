import { lazy, Suspense } from 'react';
import type { Sift } from '../app/useSift';
import type { Page } from '../shell/slots';

// A file of its own, so that opening Sift does not wait for the notes. Both columns take it from there.
const load = () => import('./told/Told');
const Versions = lazy(() => load().then((m) => ({ default: m.Versions })));
const Told = lazy(() => load().then((m) => ({ default: m.Told })));

/** The versions in the brief and the note beside them. Where only one panel fits, the note stands under its versions. */
export function newsPage({ layout }: Pick<Sift, 'layout'>): Pick<Page, 'brief' | 'code'> {
  const note = () => (
    <Suspense>
      <Told />
    </Suspense>
  );
  const under = layout.form === 'one';
  return {
    brief: () => (
      <div className="news">
        <h1>What's new</h1>
        <Suspense>
          <Versions />
        </Suspense>
        {under && note()}
      </div>
    ),
    ...(!under && { code: note }),
  };
}
