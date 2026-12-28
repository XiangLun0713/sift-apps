import type { ReactNode } from 'react';

/** What the page can show without a pointer or a key: the rules of `:hover` and its like, held on one element. */
export type State = 'hover' | 'pressed' | 'focus';
export type Story = {
  id: string;
  name: string;
  show(): ReactNode;
  state?: State;
  /** The element that has the state. Without it, the first one that can be pressed. */
  on?: string;
  /** Brings the part where it should be, such as open. Runs once it is drawn. */
  begin?(stage: HTMLElement): void;
  /** A fixed height for a part that lies over the window or fills it. The others are as high as they are. */
  tall?: number;
};
export type Part = {
  id: string;
  name: string;
  group: string;
  /** When to take it, and when not. */
  use: string;
  not: string;
  stories: Story[];
};

/** A story for each state that a pointer or a key gives. */
export const pressed = (show: () => ReactNode, on?: string): Story[] => [
  { id: 'rest', name: 'Rest', show },
  { id: 'hover', name: 'Hover', show, state: 'hover', on },
  { id: 'focus', name: 'Focus', show, state: 'focus', on },
  { id: 'pressed', name: 'Pressed', show, state: 'pressed', on },
];

/** Puts text in a box as typing does, so React hears of it. It works in a frame that has no focus too. */
export function type(box: HTMLInputElement | HTMLTextAreaElement, text: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value')!.set!.call(box, text);
  box.dispatchEvent(new Event('input', { bubbles: true }));
}
