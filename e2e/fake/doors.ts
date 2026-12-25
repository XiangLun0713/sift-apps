import type { Part } from '../fake';

export const doors: Part = (world) => ({
  doors: () => world.doors,
  save_door: (a) => {
    const { name, owners, code } = a as { name: string; owners: string[]; code: boolean };
    const was = world.doors.all.find((d) => d.name === name);
    if (was) Object.assign(was, { owners, code });
    else world.doors.all.push({ name, owners, code, key: `key-of-${name}`, seen: null, kept: 0, dropped: 0 });
    return null;
  },
  remove_door: (a) => {
    world.doors.all = world.doors.all.filter((d) => d.name !== a.name);
    return null;
  },
  suggestions: () => world.suggestions,
  permissions: () => world.permissions,
  answer_permission: (a) => {
    const before = world.permissions.length;
    world.permissions = world.permissions.filter((q) => q.id !== a.id);
    return world.permissions.length < before;
  },
  decide_suggestion: (a) => {
    const before = world.suggestions.length;
    world.suggestions = world.suggestions.filter((s) => s.id !== a.id);
    return world.suggestions.length < before;
  },
});
