import { feature } from '../feature';
import { PhoneCode, PhonePage } from './PhonePage';
import { usePhone } from './usePhone';

/** Answer questions on your phone. It reaches this Mac over your own network, and never GitHub. */
export const phone = feature({
  id: 'phone',
  use: usePhone,
  pages: (_, own) => [
    {
      id: 'phone',
      name: 'Phone',
      group: 'Connections',
      at: 4,
      brief: () => <PhonePage phone={own} />,
      code: () => <PhoneCode phone={own} />,
    },
  ],
});
