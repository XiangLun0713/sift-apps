import type { CalmState } from './useCalm';

/** Said at Home, and never on a PR, to people who knew Sift with everything on screen, until they choose or close it. */
export const ShowsLess = ({ calm }: { calm: CalmState }) =>
  calm.tells && (
    <p className="less">
      <span>Sift shows one thing at a time now.</span>
      <button type="button" className="btn sm" onClick={() => calm.showAll(true)}>
        Show everything as before
      </button>
      <button type="button" className="btn sm bare" onClick={calm.tellNoMore}>
        Close
      </button>
    </p>
  );
