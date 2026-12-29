/** Of Claude's work in 1.3, and of a draft you save meanwhile, which of the 64 places they take. */
const CLAUDE = [3, 9, 14, 22, 35, 41, 52, 60];
const YOURS = 28;
const TIMES: [what: string, before: number, now: number][] = [
  ['News about one of 80 pull requests', 24, 16],
  ['Each step while you scroll 300 files', 3.1, 0.9],
];
const Bar = ({ name, time, most }: { name: string; time: number; most: number }) => (
  <p>
    {name} <i style={{ width: `${(time / most) * 60}%` }} /> {time} ms
  </p>
);

export const Waiting = ({ title }: { title: string }) => (
  <>
    <h2>{title}</h2>
    <div className="n-places">
      <div>
        <h3>1.2: Claude can take every place</h3>
        <div data-few>
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} data-claude />
          ))}
        </div>
        <p>Your draft waits.</p>
      </div>
      <div>
        <h3>1.3: Claude gets 8 of 64</h3>
        <div>
          {Array.from({ length: 64 }, (_, i) => (
            <i key={i} data-claude={CLAUDE.includes(i) ? '' : undefined} data-yours={i === YOURS ? '' : undefined} />
          ))}
        </div>
        <p>Your draft is saved at once.</p>
      </div>
    </div>
    <div className="n-times">
      {TIMES.map(([what, before, now]) => (
        <div key={what}>
          <h3>{what}</h3>
          <Bar name="1.2" time={before} most={before} />
          <Bar name="1.3" time={now} most={before} />
        </div>
      ))}
    </div>
    <p className="n-tag">
      How long Sift is busy, timed on a Linux machine. The places are drawn for a Mac with 8 processors.
    </p>
  </>
);
