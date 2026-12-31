import './apart';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/tokens/tokens.css';
import '../src/app.css';
// Each feature brings its own styles, and some of them reach a shared part.
import '../src/features';
import './frame.css';
import { BUILT, OWN } from '../src/themes/built';
import { plainLook } from '../src/themes/look';
import { paint } from '../src/themes/paint';
import { read } from './address';
import { give, openStates } from './states';
import { PARTS } from './stories';

/** Without the address of a story, the addresses of all. */
const Every = () => (
  <ul id="every">
    {PARTS.flatMap((p) =>
      p.stories.map((s) => (
        <li key={`${p.id}/${s.id}`}>
          <a href={`#${p.id}/${s.id}`} data-tall={s.tall}>
            {p.name}, {s.name}
          </a>
        </li>
      )),
    )}
  </ul>
);

/** One story, in a page of its own, because Sift's styles are for a whole window. */
function Frame() {
  const [at, setAt] = useState(() => read(location.hash));
  const stage = useRef<HTMLDivElement>(null);
  // Before the first paint, or an address given right after it is missed.
  useLayoutEffect(() => {
    const go = () => setAt(read(location.hash));
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, []);
  const { part, story: id, density, text, room } = at;
  const look = BUILT.find((l) => l.id === at.look) ?? OWN[at.theme];
  const story = PARTS.find((p) => p.id === part)?.stories.find((s) => s.id === id);
  useLayoutEffect(() => {
    // The same names that `useLook.ts` sets, and code that is one smaller, as Sift starts with.
    const { style, dataset } = document.documentElement;
    dataset.theme = look.for;
    paint({ ...plainLook(look), room });
    dataset.density = density;
    style.setProperty('--t', `${text}px`);
    style.setProperty('--code', `${text - 1}px`);
  }, [look, room, density, text]);
  useEffect(() => {
    const e = stage.current;
    if (!e || !story) return;
    openStates(document.styleSheets);
    // Once React is done, because some parts draw again when they are opened.
    const t = setTimeout(() => {
      story.begin?.(e);
      if (story.state) give(e, story.state, story.on);
      document.body.dataset.shown = `${part}/${id}`;
    });
    return () => clearTimeout(t);
  }, [part, id, story]);
  useEffect(() => {
    const e = stage.current;
    if (!e || parent === window) return;
    const tell = () => parent.postMessage({ high: Math.ceil(e.getBoundingClientRect().height) }, '*');
    const watch = new ResizeObserver(tell);
    watch.observe(e);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another story stands in another element
  }, [story]);
  useEffect(() => {
    if (parent === window) return;
    // The first esc belongs to what is open in the story.
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) parent.postMessage('close', '*');
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  if (!story) return <Every />;
  return (
    <div id="stage" key={`${part}/${id}`} ref={stage} className={story.tall ? 'tall' : ''}>
      {story.show()}
    </div>
  );
}

document.body.classList.add('alone');
createRoot(document.getElementById('root')!).render(<Frame />);
