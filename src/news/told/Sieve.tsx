import { useEffect, useRef, useState } from 'react';
import { subscribe } from '../../themes/store';

const ALL = 214;
/** What is left, with the colour of its risk. */
const KEPT: [line: string, colour: string][] = [
  ['return send(order);', '--high'],
  ['await park(order, result.error);', '--med'],
  [".where({ state: 'parked' })", '--low'],
];
const TEXT = [
  "import { wait } from './time';",
  'const total = totalOf(cart);',
  "test('tries again', async () => {",
  '  return cart.items.reduce(add, 0);',
  '  expect(reply.ok).toBe(true);',
  "export { submit } from './submit';",
  '  const PAGE = 50;',
  '});',
  '  tidy(list, { sort: true }),',
];
const FALLING = ALL - KEPT.length;
/** `turn` is when a line falls, from 0 to 1, so that they do not go from the top down. */
const LINES = Array.from({ length: FALLING }, (_, i) => ({
  line: TEXT[(i * 7) % TEXT.length]!,
  turn: ((i * 137) % FALLING) / FALLING,
}));
const within = (n: number) => Math.max(0, Math.min(1, n));
const fallen = (turn: number, by: number) => within((by * 1.25 - turn) / 0.25);

function draw(canvas: HTMLCanvasElement, by: number) {
  const { clientWidth: width, clientHeight: height } = canvas;
  const sharp = Math.min(devicePixelRatio, 2);
  canvas.width = width * sharp;
  canvas.height = height * sharp;
  const at = canvas.getContext('2d')!;
  at.scale(sharp, sharp);
  const style = getComputedStyle(canvas);
  const columns = width > 430 ? 3 : 2;
  const rows = Math.ceil(FALLING / columns);
  const step = height / rows;
  at.fillStyle = style.color;
  at.font = `${Math.max(7, step * 0.95)}px ${style.fontFamily}`;
  LINES.forEach(({ line, turn }, i) => {
    const gone = fallen(turn, by);
    if (gone >= 1) return;
    const left = (Math.floor(i / rows) * width) / columns;
    at.save();
    at.beginPath();
    at.rect(left, 0, width / columns - 10, height);
    at.clip();
    at.globalAlpha = (0.3 + turn * 0.3) * (1 - gone);
    at.fillText(line, left, ((i % rows) + 1) * step + gone ** 2 * height * 0.5);
    at.restore();
  });
  const size = Math.min(20, width / 22);
  at.globalAlpha = within((by * 1.25 - 0.55) / 0.5);
  at.font = `600 ${size}px ${style.fontFamily}`;
  KEPT.forEach(([line, colour], i) => {
    const top = height * (0.25 + i * 0.25);
    // The colours of a risk are made for two grounds, so the page works out which it is.
    at.fillStyle = getComputedStyle(canvas.parentElement!.querySelector(`[data-risk='${colour}']`)!).color;
    at.fillRect(0, top - size * 1.2, 5, size * 1.7);
    at.fillStyle = style.color;
    at.fillText(line, 18, top);
  });
}

/** 214 changed lines. All but three fall while you drag. */
export function Sieve({ title }: { title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [by, setBy] = useState(30);
  useEffect(() => {
    const again = () => draw(canvas.current!, by / 100);
    const sized = new ResizeObserver(again);
    sized.observe(canvas.current!);
    // Once the page has the colours of the other look.
    const stop = subscribe(() => requestAnimationFrame(again));
    return () => {
      sized.disconnect();
      stop();
    };
  }, [by]);
  const left = ALL - LINES.filter(({ turn }) => fallen(turn, by / 100) >= 0.6).length;
  return (
    <div className="n-two">
      <div className="n-words">
        <h2>{title}</h2>
        <p className="n-count">
          <b>{left}</b> {left === KEPT.length ? 'worth reading' : 'changed lines'}
        </p>
        <input type="range" aria-label="Sift the lines" value={by} onChange={(e) => setBy(+e.target.value)} />
        <p className="n-tag">Drag to sift them. Sift marks the few places worth reading.</p>
      </div>
      <div className="n-lines">
        <canvas ref={canvas} aria-hidden />
        {KEPT.map(([, colour]) => (
          <i key={colour} data-risk={colour} style={{ color: `var(${colour})` }} />
        ))}
      </div>
    </div>
  );
}
