import type { Part } from '../fake';

/** Reports are off, as in Sift itself, until a test gives `world.crashes` a list. */
export const report: Part = (world) => {
  let place = '';
  return {
    check_sift: () => world.found,
    crashes: () => world.crashes,
    crashes_told: () => {
      for (const c of world.crashes ?? []) c.told = true;
    },
    stands_at: (a) => {
      place = String(a.place);
    },
    page_crashed: (a) => {
      const { file, line, column, stopped } = a as { file: string; line: number; column: number; stopped: boolean };
      world.crashes?.unshift({ version: '1.0.0', place, file, line, column, stopped, told: false });
    },
  };
};
