import { canTurnOff, PARTS } from '../panels/parts';
import { SECTIONS } from '../panels/places';
import { Switch } from '../settingParts';
import type { Parts } from '../shell/useParts';

export const PANELS = 'Panels of Sift';
/** The parts of Sift itself that a review can do without. They are no plugins, so they stand here. */
export const Panels = ({ parts }: { parts: Parts }) => (
  <section aria-label={PANELS} data-setting={PANELS} className="ownpanels">
    <h2>{PANELS}</h2>
    <p className="mid">Turn off what you never look at. It is gone everywhere, and comes back to its place.</p>
    {Object.keys(PARTS)
      .filter(canTurnOff)
      .map((id) => (
        <div className="setrow" data-part={id} key={id}>
          <span>
            {SECTIONS[id]}
            <small>{PARTS[id]!.does}</small>
          </span>
          <span className="ctl">
            <Switch name={`Turn on ${SECTIONS[id]}`} on={!parts.isOff(id)} onChange={(to) => parts.turnPart(id, to)} />
          </span>
        </div>
      ))}
  </section>
);
