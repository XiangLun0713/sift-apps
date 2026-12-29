import { useCallback, useEffect, useRef } from 'react';
import { isStill } from '../../still';
import type { Note } from './note';

type Grain = { x: number; y: number; size: number; colour: string; from: number };
/** Milliseconds until the last grain starts. */
const POUR = 1100;
/** From higher up a fall takes longer, as it does for real. */
const fallOf = (height: number) => 26 * Math.sqrt(height);

/** The same heap each time, because its numbers start from the name. Its foot is at `floor`. */
function grains({ name, grain }: Note, width: number, height: number, floor: number): Grain[] {
  let seed = name.charCodeAt(0) * 7919;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = Math.min(2600, Math.round(width * 4.2 * Math.max(1, height / 150)));
  return Array.from({ length: count }, (_, i) => {
    const x = (next() + next() + next()) / 3 - 0.5;
    const top = Math.max(0, 1 - Math.abs(x) * 2.35) ** 1.25;
    return {
      x: width / 2 + x * width * 0.98,
      y: floor - 3 - next() * top * height * 0.74,
      size: 0.9 + next() * 1.7,
      colour: grain[Math.floor(next() * grain.length)]!,
      from: (i / count) * (POUR - 200) + next() * 200,
    };
  });
}
function paint(at: CanvasRenderingContext2D, all: Grain[], time: number, fall: number) {
  at.clearRect(0, 0, at.canvas.width, at.canvas.height);
  for (const { x, y, size, colour, from } of all) {
    const fallen = Math.min(1, (time - from) / fall);
    if (fallen <= 0) continue;
    at.fillStyle = colour;
    at.beginPath();
    // Out of sight at first, just above the edge.
    at.arc(x, (y + 4) * fallen ** 2 - 4, size, 0, 7);
    at.fill();
  }
}

type Props = { of: Note; /** Falls when you get to it, and again when you press it. */ again?: boolean };
/** A heap of what the release is named after. Its grains fall from the top edge of the section it stands in. */
export function Heap({ of, again }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);
  const pour = useCallback(
    (falls: boolean) => {
      cancelAnimationFrame(frame.current);
      const at = canvas.current!;
      const box = at.parentElement!;
      const { clientWidth: width, clientHeight: height } = box;
      const edge = box.closest('header, section')!.getBoundingClientRect().top;
      // The canvas reaches up to that edge. Only its foot has a place in the page.
      const floor = height + Math.max(0, box.getBoundingClientRect().top - edge);
      at.style.height = `${floor}px`;
      const sharp = Math.min(devicePixelRatio, 2);
      at.width = width * sharp;
      at.height = floor * sharp;
      const ink = at.getContext('2d')!;
      ink.scale(sharp, sharp);
      const all = grains(of, width, height, floor);
      const fall = fallOf(floor);
      if (!falls || isStill()) return paint(ink, all, Number.MAX_VALUE, fall);
      const start = performance.now();
      const step = (now: number) => {
        paint(ink, all, now - start, fall);
        if (now - start < POUR + fall) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [of],
  );
  useEffect(() => {
    const at = canvas.current!.parentElement!;
    let width = 0;
    const sized = new ResizeObserver(() => {
      if (at.clientWidth === width) return;
      // The first time it falls. After that the window only got another width.
      if (width || !again) pour(!width);
      width = at.clientWidth;
    });
    sized.observe(at);
    const near = new IntersectionObserver(
      ([seen]) => {
        if (!seen?.isIntersecting) return;
        near.disconnect();
        pour(true);
      },
      { threshold: 0.4 },
    );
    if (again) near.observe(at);
    return () => {
      sized.disconnect();
      near.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [pour, again]);
  const heap = <canvas ref={canvas} aria-hidden />;
  return again ? (
    <button type="button" className="n-heap" aria-label={`Sift the ${of.name} again`} onClick={() => pour(true)}>
      {heap}
    </button>
  ) : (
    <div className="n-heap">{heap}</div>
  );
}
