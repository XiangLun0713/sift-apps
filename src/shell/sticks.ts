/**
 * Marks a heading while it stands over what scrolls under it, with `data-stuck`. Only then it gets a ground, because at
 * rest that would be a bar across the backdrop. Its `top` in the styles is one pixel out of sight, which tells the two apart.
 */
export function sticks(heading: HTMLElement | null) {
  if (!heading) return;
  const over = new IntersectionObserver(
    (all) => {
      // When several wait, the last is how it is now.
      const at = all.at(-1)!;
      const isUp = at.boundingClientRect.top < (at.rootBounds?.top ?? 0);
      heading.toggleAttribute('data-stuck', at.intersectionRatio < 1 && isUp);
    },
    { root: heading.closest('.scroll'), threshold: [0.5, 1] },
  );
  over.observe(heading);
  return () => over.disconnect();
}
