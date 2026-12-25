import type { Part } from '../fake';

export const links: Part = () => {
  let takes = false;
  return {
    link_place: () => null,
    takes_links: () => takes,
    take_links: (a) => {
      takes = a.on as boolean;
    },
  };
};
