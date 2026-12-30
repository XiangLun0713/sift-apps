import type { Part } from '../fake';

export const queue: Part = (world, { keyOf }) => ({
  queue: () => ({ ...world.queue, by: world.settings.ai ? (world.settings.ai.by.read ?? null) : 'claude' }),
  one: (a) =>
    [...world.queue.queue.asked, ...world.queue.queue.mine, ...world.queue.queue.agents].find(
      (p) => keyOf(p) === keyOf(a.pr),
    ) ?? null,
  find_prs: () => [],
  people: () => [{ login: 'kim', name: 'Kim' }],
  description: () => world.description,
  known_description: () => null,
  files: (a) => {
    const pr = a.pr as unknown as { headRefOid: string };
    const { [keyOf(pr)]: ms } = world.late;
    if (world.lost[keyOf(pr)]) throw world.lost[keyOf(pr)];
    const known =
      Object.entries(world.files).find(([k]) => k === `${keyOf(pr)}@${pr.headRefOid}`) ??
      Object.entries(world.files).find(([k]) => k.startsWith(`${keyOf(pr)}@`));
    const all = known?.[1] ?? [];
    return ms ? new Promise((done) => setTimeout(() => done(all), ms)) : all;
  },
  files_at: (a) => Object.entries(world.files).find(([k]) => k === `${keyOf(a.pr)}@${a.oid}`)?.[1] ?? [],
  file_text: (a) => world.texts[String(a.path)] ?? Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join('\n'),
});
