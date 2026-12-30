import { createElement } from 'react';
import { feature } from '../feature';
import { KeyActions, KeyBoard } from './KeyboardPage';
import { useKeyboard } from './useKeyboard';

export const keyboard = feature({
  id: 'keyboard',
  use: useKeyboard,
  pages: (sift, keys) => [
    {
      id: 'keys',
      name: 'Keyboard',
      group: 'For your reviews',
      at: 6,
      finds: [
        ['Single letter keys', 'shortcuts off accessibility voice slip mistake'],
        ['Light the key that helps', 'hint learn glow highlight next pause'],
        ['Time to undo', 'longer seconds minute accessibility slow'],
      ],
      brief: () => createElement(KeyActions, { keys, onAll: () => sift.sheet.setPanel('keys') }),
      code: () => createElement(KeyBoard, { keys, busy: !!sift.sheet.panel }),
    },
  ],
});
