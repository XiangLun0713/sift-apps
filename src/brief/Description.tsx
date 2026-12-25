import { useDescription } from '../description';
import { Html } from '../Html';
import type { Pr } from '../model';

export function Description({ pr }: { pr: Pr }) {
  const { html, error } = useDescription(pr.raw);
  if (html === undefined) {
    if (error) return <p className="mid">{error}</p>;
    // About as tall as the text will be, going by its source.
    const rows = (pr.raw.body || 'None')
      .split('\n')
      .reduce((n, l) => n + (l.trim() ? Math.ceil(l.length / 58) : 0.5), 0);
    return (
      <div className="ghosts one" style={{ height: `calc(${rows * 1.45}em + 14px)` }}>
        <i />
      </div>
    );
  }
  return <Html html={html || '<p>No description.</p>'} />;
}
