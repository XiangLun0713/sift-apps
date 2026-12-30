import type { Sift } from '../app/useSift';
import { aiOf, give, type JobId, type ServiceId, SERVICES, whoCan, whoDoes } from './services';

type PickerProps = { name: string; of: ServiceId[]; value: ServiceId | undefined; onPick(id: ServiceId): void };
export const Picker = ({ name, of, value, onPick }: PickerProps) => (
  <select aria-label={name} value={value ?? ''} onChange={(e) => onPick(e.target.value as ServiceId)}>
    {!value && <option value="">Nobody yet</option>}
    {of.map((id) => (
      <option key={id} value={id}>
        {SERVICES[id].name}
      </option>
    ))}
  </select>
);

/** Who did this, and the others who could. It is there only once there is something to choose. */
export function Swap({ sift, job, says }: { sift: Sift; job: JobId; says: string }) {
  const { chosen: config, onConfig, notices } = sift;
  const ai = aiOf(config);
  const all = whoCan(ai, job);
  if (all.length < 2 || config.reading === 'off') return null;
  return (
    <p className="swap mid">
      <label className="sortb">
        {says}{' '}
        <Picker
          name={says}
          of={all}
          value={whoDoes(ai, job)}
          onPick={(id) => void onConfig({ ...config, ai: give(ai, job, id) }).catch(notices.say)}
        />
        <span className="dim">▾</span>
      </label>
    </p>
  );
}
