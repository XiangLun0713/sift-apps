import type { Updates } from '../api';

/** The way of a new version, with a mark where it is now. It repeats the page, so a screen reader passes over it. */
export function Way({ of: u }: { of: Updates | undefined }) {
  if (!u) return null;
  const at = u.ready ? 2 : u.loading ? 1 : 0;
  const steps = [
    ['Look', u.by_itself ? 'Once a day' : 'When you press Look now'],
    ['Load', u.loading ? `Sift ${u.loading}` : 'In the background, and only what Sift signed'],
    ['Wait for you', u.ready ? `Sift ${u.ready}` : 'Never in the middle of a review'],
    ['Restart', u.ready ? `Sift ${u.version} stays as the way back` : 'The version you had stays as the way back'],
  ];
  return (
    <ol className="way" aria-hidden="true">
      {steps.map(([name, what], i) => (
        <li key={name} className={i < at ? 'done' : i === at ? 'now' : undefined}>
          <b>{name}</b>
          <span>{what}</span>
        </li>
      ))}
    </ol>
  );
}
