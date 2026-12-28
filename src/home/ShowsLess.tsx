import type { PinState } from './usePins';

/** Said once to people who knew Sift with everything on screen. It goes away with the first pin, or when they close it. */
export const ShowsLess = ({ pins }: { pins: PinState }) =>
  pins.tells && (
    <p className="less">
      <span>Sift shows less at first.</span>
      <button type="button" className="btn sm" onClick={() => pins.pinAll(true)}>
        Show everything as before
      </button>
      <button type="button" className="btn sm bare" onClick={pins.tellNoMore}>
        Close
      </button>
    </p>
  );
