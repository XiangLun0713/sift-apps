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
    const known =
      Object.entries(world.files).find(([k]) => k === `${keyOf(pr)}@${pr.headRefOid}`) ??
      Object.entries(world.files).find(([k]) => k.startsWith(`${keyOf(pr)}@`));
    return known?.[1] ?? [];
  },
  files_at: (a) => Object.entries(world.files).find(([k]) => k === `${keyOf(a.pr)}@${a.oid}`)?.[1] ?? [],
  file_text: (a) => world.texts[String(a.path)] ?? Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join('\n'),
});
