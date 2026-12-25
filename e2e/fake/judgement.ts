import type { Part } from '../fake';

export const judgement: Part = (world, { keyOf }) => ({
  past_prs: () =>
    Object.keys(world.files).map((name) => {
      const [, owner, repo, number, commit] = /^(.+)\/(.+)#(\d+)@(.+)$/.exec(name)!;
      return { owner, repo, number: Number(number), commit };
    }),
  past_files: (a) => JSON.stringify(world.files[`${keyOf(a.pr)}@${a.commit}`] ?? []),
});
