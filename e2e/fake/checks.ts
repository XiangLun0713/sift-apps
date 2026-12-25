import type { Part } from '../fake';

export const checks: Part = (world) => ({
  checks: () => world.checks,
  check_log: () => ({ text: '2026-01-06T08:00:01.0Z ##[error]It broke here', cut: false, steps: [] }),
  rerun: () => null,
});
