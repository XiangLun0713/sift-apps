import type { Part } from '../fake';

export const places: Part = (world) => ({
  copies: () => {
    const { code, folders, copies } = world.settings;
    const all = [code, ...folders].filter(Boolean);
    const found = Object.entries(world.copies);
    const inside = (dir: string) => all.some((f) => dir.startsWith(`${f}/`) || dir === f);
    return {
      folders: all.map((f) =>
        f.startsWith('/nothing') ? null : found.filter(([, at]) => at.some((d) => d.startsWith(`${f}/`))).length,
      ),
      full: all.map((f) => world.full.includes(f)),
      repos: Object.fromEntries(
        found.map(([repo, at]) => [repo, at.filter(inside)] as const).filter(([, at]) => at.length),
      ),
      wrong: Object.entries(copies)
        .filter(([repo, dir]) => !world.copies[repo.toLowerCase()]?.includes(dir))
        .map(([repo]) => repo.toLowerCase()),
    };
  },
});
