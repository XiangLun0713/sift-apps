import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { inSift } from './apart';
import '../src/tokens/tokens.css';
import { BUILT, OWN } from '../src/themes/built';
import './book.css';
import { type At, read, ROOM, TEXT, WIDTH, write } from './address';
import { PARTS } from './stories';
import type { Part, Story } from './story';

const START = 120;

/** The story in a window of its own. A new size or theme reaches it without loading it again. */
function Framed({ at, name, tall }: { at: At; name: string; tall: number | undefined }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [high, setHigh] = useState(tall ?? START);
  const address = `frame.html${write(at)}`;
  const first = useRef(address);
  useEffect(() => {
    if (tall) return;
    const hear = (e: MessageEvent<{ high?: unknown }>) => {
      if (e.source === frame.current?.contentWindow && typeof e.data.high === 'number') setHigh(e.data.high);
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, [tall]);
  useEffect(() => {
    if (!inSift) return;
    const close = (e: MessageEvent<unknown>) => {
      if (e.source === frame.current?.contentWindow && e.data === 'close') parent.postMessage('close', '*');
    };
    addEventListener('message', close);
    return () => removeEventListener('message', close);
  }, []);
  useEffect(() => {
    if (first.current === address) return;
    first.current = '';
    // `replace`, or each step of a slider would be one more page to go back through.
    frame.current?.contentWindow?.location.replace(new URL(address, location.href));
  }, [address]);
  const [src] = useState(address);
  return <iframe ref={frame} src={src} title={name} style={{ width: at.width, height: high + 2 }} />;
}

const fits = (words: string, query: string) => words.toLowerCase().includes(query.trim().toLowerCase());
/** What the search leaves: a part by its own name with all its stories, or only the stories that fit. */
const left = (query: string): [Part, Story[]][] =>
  PARTS.map((p): [Part, Story[]] => [
    p,
    fits(p.name, query) ? p.stories : p.stories.filter((s) => fits(s.name, query)),
  ]).filter(([, stories]) => stories.length);

function Names({ at }: { at: At }) {
  const [query, setQuery] = useState('');
  const found = left(query);
  const link = (part: Part, story?: Story) => ({
    href: write({ ...at, part: part.id, story: story?.id ?? '' }),
    'aria-current':
      at.part === part.id && (at.story === (story?.id ?? '') || part.stories.length === 1)
        ? ('page' as const)
        : undefined,
  });
  useEffect(() => {
    document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another place in the book has another name on the left
  }, [at.part, at.story]);
  return (
    <nav aria-label="Parts">
      <input
        type="search"
        aria-label="Search the parts"
        placeholder="Search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {[...Map.groupBy(found, ([p]) => p.group)].map(([group, parts]) => (
        <section key={group}>
          <h2>{group}</h2>
          <ul>
            {parts.map(([p, stories]) => (
              <li key={p.id}>
                <a {...link(p)}>{p.name}</a>
                {p.stories.length > 1 && (query.trim() || at.part === p.id) && (
                  <ul>
                    {stories.map((s) => (
                      <li key={s.id}>
                        <a {...link(p, s)}>{s.name}</a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!found.length && <p>No part has this name.</p>}
    </nav>
  );
}

function Book() {
  const [at, setAt] = useState(() => read(location.hash));
  useEffect(() => {
    const go = () => setAt(read(location.hash));
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = at.theme;
  }, [at.theme]);
  useEffect(() => {
    if (!inSift) return;
    // The first esc empties the search.
    const key = (e: KeyboardEvent) => {
      const typed = e.target instanceof HTMLInputElement && e.target.type === 'search' && e.target.value;
      if (e.key === 'Escape' && !typed) parent.postMessage('close', '*');
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  /** How it looks belongs to the address, but it is not a step to go back to. */
  const look = (part: Partial<At>) => {
    const next = { ...at, ...part };
    history.replaceState(null, '', write(next));
    setAt(next);
  };
  const part = PARTS.find((p) => p.id === at.part) ?? PARTS[0]!;
  const stories = part.stories.filter((s) => !at.story || s.id === at.story);
  return (
    <>
      <header>
        {!inSift && <b>Sift design book</b>}
        <label>
          Theme
          <select value={at.theme} onChange={(e) => look({ theme: e.target.value as At['theme'] })}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label>
          Look
          <select value={at.look} onChange={(e) => look({ look: e.target.value })}>
            <option value="">Sift's own</option>
            {BUILT.filter((l) => l !== OWN[l.for]).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Room
          <input
            type="range"
            min={ROOM.least}
            max={ROOM.most}
            step={5}
            value={at.room}
            onChange={(e) => look({ room: Number(e.target.value) })}
          />
          <output>{at.room} %</output>
        </label>
        <label>
          Density
          <select value={at.density} onChange={(e) => look({ density: e.target.value as At['density'] })}>
            <option value="comfortable">Comfortable</option>
            <option value="compact">Compact</option>
          </select>
        </label>
        <label>
          Text size
          <input
            type="range"
            min={TEXT.least}
            max={TEXT.most}
            value={at.text}
            onChange={(e) => look({ text: Number(e.target.value) })}
          />
          <output>{at.text} px</output>
        </label>
        <label>
          Width
          <input
            type="range"
            min={WIDTH.least}
            max={WIDTH.most}
            step={20}
            value={at.width}
            onChange={(e) => look({ width: Number(e.target.value) })}
          />
          <output>{at.width} px</output>
        </label>
      </header>
      <Names at={{ ...at, part: part.id }} />
      <main key={part.id}>
        <h1>{part.name}</h1>
        <dl>
          <dt>Use it</dt>
          <dd>{part.use}</dd>
          <dt>Not</dt>
          <dd>{part.not}</dd>
        </dl>
        {stories.map((s) => (
          <figure key={s.id}>
            {part.stories.length > 1 && (
              <figcaption>
                <a href={write({ ...at, part: part.id, story: s.id })}>{s.name}</a>
              </figcaption>
            )}
            <Framed at={{ ...at, part: part.id, story: s.id }} name={`${part.name}, ${s.name}`} tall={s.tall} />
          </figure>
        ))}
        {!stories.length && <p>This part has no story with that name.</p>}
      </main>
    </>
  );
}

createRoot(document.getElementById('book')!).render(<Book />);
