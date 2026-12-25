import type { Part } from '../fake';

export const phone: Part = (world) => ({
  phone_state: () => world.phone,
  phone_certificate: () => {
    world.phone.address = 'https://studio.local:47438/';
    return null;
  },
  phone_code: () => {
    world.phone.address = 'https://studio.local:47438/';
    world.phone.pairing = { digits: '12345678', until: Date.now() / 1000 + 600 };
    return null;
  },
  phone_unpair: (a) => {
    world.phone.phones = world.phone.phones.filter((p) => p.id !== a.id);
    return null;
  },
  phone_pack: () => null,
  phone_yes: () => world.phoneYes.splice(0),
  phone_answers: () => world.phoneAnswers,
  phone_took: (a) => {
    world.phoneAnswers = world.phoneAnswers.filter((x) => !(a.ids as string[]).includes(x.id));
    return null;
  },
});
