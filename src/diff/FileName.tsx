import { Chevron } from '../bits';

/** The name of a file over its lines. A press folds them away, and the folder is the first to go when there is no room. */
export function FileName({ path, shut, onFold }: { path: string; shut: boolean; onFold(): void }) {
  const cut = path.lastIndexOf('/') + 1;
  return (
    <button type="button" className="fold" aria-expanded={!shut} onClick={onFold}>
      <Chevron />
      <span className="n">
        &lrm;<i>{path.slice(0, cut)}</i>
        {path.slice(cut)}
      </span>
    </button>
  );
}
