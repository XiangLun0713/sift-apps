import type { ReactNode } from 'react';
import { Sign } from './worlds/Sign';

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    className="icon"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);
export const SyncIcon = () => (
  <Sign name="sync">
    <Icon>
      <path d="M13.3 6.2A5.6 5.6 0 0 0 3.4 4.9M2.7 9.8a5.6 5.6 0 0 0 9.9 1.3" />
      <path d="M3.2 2v3h3M12.8 14v-3h-3" />
    </Icon>
  </Sign>
);
export const FocusIcon = () => (
  <Sign name="focus">
    <Icon>
      <circle cx="8" cy="8" r="5.6" />
      <circle cx="8" cy="8" r="1.7" fill="currentColor" stroke="none" />
    </Icon>
  </Sign>
);
export const IdeaIcon = () => (
  <Sign name="idea">
    <Icon>
      <path d="M6 11.2c0-1.4-2-2.1-2-4.5a4 4 0 0 1 8 0c0 2.4-2 3.1-2 4.5zM6.4 13.6h3.2" />
    </Icon>
  </Sign>
);
export const StackIcon = () => (
  <Sign name="stack">
    <Icon>
      <path d="M8 2 14 5 8 8 2 5zM2.4 8.2 8 11l5.6-2.8M2.4 11.2 8 14l5.6-2.8" />
    </Icon>
  </Sign>
);
export const GearIcon = () => (
  <Sign name="gear">
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.82 1.18V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0-1.18-2.82H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 2.82 1.18l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  </Sign>
);
export const HelpIcon = () => (
  <Sign name="help">
    <Icon>
      <circle cx="8" cy="8" r="6.4" />
      <path d="M6.1 6.3a1.9 1.9 0 1 1 2.7 1.8c-.5.3-.8.6-.8 1.2M8 11.4h.01" />
    </Icon>
  </Sign>
);
export const LayoutIcon = () => (
  <Sign name="layout">
    <Icon>
      <rect x="1.6" y="2.2" width="12.8" height="11.6" rx="2" />
      <path d="M6 2.4v11.2M6.2 8.5h8" />
    </Icon>
  </Sign>
);
export const PetIcon = () => (
  <Sign name="pet">
    <Icon>
      <path d="M2.6 13.4V6.6l1.2-4.2 2.9 2.4h2.6l2.9-2.4 1.2 4.2v6.8z" />
      <path d="M6.2 8.6v.6M9.8 8.6v.6" />
    </Icon>
  </Sign>
);
export const SearchIcon = () => (
  <Sign name="search">
    <Icon>
      <circle cx="7" cy="7" r="4.4" />
      <path d="M10.4 10.4 14 14" />
    </Icon>
  </Sign>
);
export const SpeechIcon = () => (
  <Icon>
    <path d="M2.2 3.4h11.6v7.6H7.2l-2.8 2.6V11H2.2z" />
  </Icon>
);
/** What you drag something by. */
export const GripIcon = () => (
  <Icon>
    <path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" strokeWidth="1.8" />
  </Icon>
);
export const MoreIcon = () => (
  <Sign name="more">
    <Icon>
      <path d="M3.5 8h.01M8 8h.01M12.5 8h.01" strokeWidth="2" />
    </Icon>
  </Sign>
);
