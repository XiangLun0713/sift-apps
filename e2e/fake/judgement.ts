import type { Part } from '../fake';

export const judgement: Part = (world, { keyOf }) => ({
  past_prs: () =>
    Object.keys(world.files).map((name) => {
      const [, owner, repo, number, commit] = /^(.+)\/(.+)#(\d+)@(.+)$/.exec(name)!;
      return { owner, repo, number: Number(number), commit };
    }),
  past_files: (a) => JSON.stringify(world.files[`${keyOf(a.pr)}@${a.commit}`] ?? []),
  taste_page: () => ({ lines: world.taste, decided: world.decided, enough: 5 }),
  save_taste: (a) => {
    world.taste = (a.lines as string[]).map((l) => l.trim()).filter(Boolean);
    return world.taste;
  },
  scars_page: () => world.scars,
  suggest_taste: () => ({
    lines: [
      { line: 'Leave naming alone', why: 'You dropped 4 of 5 comments about names.' },
      { line: 'Ask for a test when money is involved', why: 'You kept all 3 comments about prices.' },
    ],
  }),
});
