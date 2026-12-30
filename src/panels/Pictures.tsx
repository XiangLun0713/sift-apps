import { useMemo } from 'react';
import { useDescription } from '../description';
import type { Pr } from '../model';
import { Waits } from '../Waits';

/** Known from the text alone, so the section never comes in late. */
export const hasPictures = (pr: Pr) => /!\[|<img\s/i.test(pr.raw.body ?? '');

/** The pictures of the description, side by side, such as before and after. */
export function Pictures({ pr }: { pr: Pr }) {
  const { html, error } = useDescription(pr.raw);
  const all = useMemo(
    () => [...new DOMParser().parseFromString(html ?? '', 'text/html').querySelectorAll('img')],
    [html],
  );
  if (html === undefined)
    return error ? <p className="mid">{error}</p> : <Waits says="Getting the pictures" shape="rows" rows={2} />;
  if (!all.length) return <p className="mid">There are no pictures in the description.</p>;
  return (
    <div className="shots">
      {all.map((e) => (
        <figure key={e.src}>
          <img src={e.src} alt={e.alt} />
          {e.alt && <figcaption>{e.alt}</figcaption>}
        </figure>
      ))}
    </div>
  );
}
