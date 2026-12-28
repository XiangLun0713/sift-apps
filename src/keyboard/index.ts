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
      group: 'Experience',
      at: 3,
      brief: () => createElement(KeyActions, { keys, onAll: () => sift.sheet.setPanel('help') }),
      code: () => createElement(KeyBoard, { keys, busy: !!sift.sheet.panel }),
    },
  ],
});
