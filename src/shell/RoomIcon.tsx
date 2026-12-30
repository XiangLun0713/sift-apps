/** One line drawing for each line of the settings, so that the eye finds it before it reads. */
const PATHS: Record<string, string> = {
  start: 'M3.5 14V2.5h8.6l-2 3 2 3H3.5',
  repos: 'M3 12.6V3.4A1.4 1.4 0 0 1 4.4 2H13v12H4.4A1.4 1.4 0 0 1 3 12.6a1.4 1.4 0 0 1 1.4-1.4H13M6 5h4',
  sync: 'M8 2a4 4 0 0 0-4 4c0 3.6-1.5 4.8-1.5 5.4h11C13.5 10.8 12 9.6 12 6a4 4 0 0 0-4-4zM6.6 13.7h2.8',
  risk: 'M8 1.8 13.4 3.8v4c0 3.2-2.2 5.3-5.4 6.5-3.2-1.2-5.4-3.3-5.4-6.5v-4zM8 5v3.4M8 10.6h.01',
  comments: 'M2.2 3.4h11.6v7.6H7.2l-2.8 2.6V11H2.2zM5 6h6M5 8.3h3.6',
  connect:
    'M4 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM12 6.4A2.2 2.2 0 1 0 12 2a2.2 2.2 0 0 0 0 4.4zM12 14a2.2 2.2 0 1 0 0-4.4A2.2 2.2 0 0 0 12 14zM6 7l4-1.8M6 9l4 1.8',
  you: 'M8 8a2.8 2.8 0 1 0 0-5.6A2.8 2.8 0 0 0 8 8zM2.8 14c.4-2.7 2.4-4 5.2-4s4.8 1.3 5.2 4',
  look: 'M8 2a6 6 0 1 0 0 12c1.3 0 1.5-.9 1-1.7-.5-.9 0-1.9 1-1.9h1.7C13.2 10.4 14 9.3 14 8a6 6 0 0 0-6-6zM5 7h.01M7.5 4.9h.01M10.7 6.1h.01',
  keys: 'M1.8 4h12.4v8H1.8zM4.4 6.6h.01M7 6.6h.01M9.6 6.6h.01M11.9 6.6h.01M5 9.5h6',
  links:
    'M6.7 9.3a2.6 2.6 0 0 0 3.7 0l2.3-2.3A2.6 2.6 0 0 0 9 3.3l-.8.8M9.3 6.7a2.6 2.6 0 0 0-3.7 0L3.3 9A2.6 2.6 0 0 0 7 12.7l.8-.8',
  terminal: 'M1.8 2.8h12.4v10.4H1.8zM4.5 6l2 2-2 2M8.3 10.2h3',
  market:
    'M2.6 6.6V13.4h10.8V6.6M1.8 5.2 3.2 2.4h9.6l1.4 2.8c0 1.9-3.1 1.9-3.1 0 0 1.9-3.1 1.9-3.1 0 0 1.9-3.1 1.9-3.1 0 0 1.9-3.1 1.9-3.1 0z',
  plugins: 'M5.6 4.6V2M10.4 4.6V2M3.6 4.6h8.8v3.2a4.4 4.4 0 0 1-8.8 0zM8 12.2V14.4',
  pet: 'M2.6 13.4V6.6l1.2-4.2 2.9 2.4h2.6l2.9-2.4 1.2 4.2v6.8zM6.2 8.6v.6M9.8 8.6v.6',
  news: 'M8 1.8 9.8 5.6 14 6.1l-3.1 2.9.8 4.2L8 11.1l-3.7 2.1.8-4.2L2 6.1l4.2-.5z',
  app: 'M8 2v7.6M4.8 6.6 8 9.8l3.2-3.2M2.6 11.4v2.2h10.8v-2.2',
  book: 'M2.4 2.4h4.8v4.8H2.4zM8.8 8.8h4.8v4.8H8.8zM11.2 2.2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM2.4 13.6 4.8 9l2.4 4.6z',
  report: 'M8 2.2 14.4 13.4H1.6zM8 6.4v3.2M8 11.4h.01',
};
const OTHER = 'M8 3v10M3 8h10';
export const RoomIcon = ({ id }: { id: string }) => (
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
    <path d={PATHS[id] ?? OTHER} />
  </svg>
);
