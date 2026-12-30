import type { Part } from '../fake';
import type { World } from '../world';

export const sift: Part = (world) => {
  const saved = sessionStorage.getItem('fake.settings');
  if (saved) world.settings = JSON.parse(saved);
  return {
    status: () => world.status,
    settings: () => world.settings,
    save_settings: (a) => {
      world.settings = a.next as World['settings'];
      sessionStorage.setItem('fake.settings', JSON.stringify(a.next));
    },
    setup_state: () => world.setup_state,
    sign_in: () => ({ code: 'AB12-CD34', copied: true }),
    stop_sign_in: () => null,
    check_now: () => null,
    browse: () => null,
    can_hear: () => null,
    test_alert: () => null,
    set_at_login: () => null,
    who_does_what: () =>
      world.does.map(([work, job, model]) => {
        const { ai } = world.settings;
        const by = ai ? ai.connected.find((id) => id === ai.by[job]) : 'claude';
        return { work, by: by ?? null, model: by === 'claude' ? model : '' };
      }),
    set_waiting: () => null,
    set_reviewing: () => null,
    close_window: () => null,
  };
};
