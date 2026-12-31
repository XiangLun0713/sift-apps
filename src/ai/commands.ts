import type { Sift } from '../app/useSift';
import type { Command } from '../Palette';
import { aiOf, EACH, EVERY, give, JOBS, SERVICES, whoCan, whoDoes } from './services';

/** In ⌘K: give one kind of work to another service you connected. */
export function swaps({ chosen: config, onConfig, notices }: Sift): Command[] {
  const ai = aiOf(config);
  return EACH.flatMap((job) =>
    whoCan(ai, job)
      .filter((id) => id !== whoDoes(ai, job))
      .map((id) => ({
        id: `ai ${job} ${id}`,
        name: `${JOBS[job].name} with ${SERVICES[id].name}`,
        also: `ai service swap change model ${EVERY.join(' ')}`,
        run: () =>
          void onConfig({ ...config, ai: give(ai, job, id) }).then(
            () => notices.say(`${SERVICES[id].name} does this from now on`),
            notices.say,
          ),
      })),
  );
}
