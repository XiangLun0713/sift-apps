import type { Page } from '@playwright/test';

/**
 * What can be pressed and is too small: under 24 by 24 pixels, with something else to press so close that a circle of 24
 * around it would touch it (WCAG 2.2, 2.5.8). A word in a sentence may be as small as its text. The chart of the diff is a map, and the
 * arrows and the names of the files go to the same places.
 */
export const small = (page: Page, within = 'body') =>
  page.evaluate((where) => {
    const LEAST = 24;
    const root = document.querySelector(where)!;
    const all = [...root.querySelectorAll<HTMLElement>('button, a, input, select, textarea, summary')].flatMap((e) => {
      const hit = (e.matches('input') && e.closest('label')) || e;
      const box = hit.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const top = document.elementFromPoint(x, y);
      // Out of sight, behind something, or only drawn for as long as the pointer is near.
      if (
        !box.width ||
        e.matches(':disabled') ||
        hit.closest('.sieve') ||
        !top ||
        !(hit.contains(top) || top.contains(hit)) ||
        getComputedStyle(hit).opacity === '0'
      )
        return [];
      return [{ e: hit, box, x, y }];
    });
    const isSmall = (b: DOMRect) => b.width < LEAST - 0.5 || b.height < LEAST - 0.5;
    return all.flatMap(({ e, box, x, y }) => {
      const inText = getComputedStyle(e).display === 'inline';
      if (!isSmall(box) || inText) return [];
      const near = all.find((o) => {
        if (o.e === e || o.e.contains(e) || e.contains(o.e)) return false;
        if (isSmall(o.box) && Math.hypot(o.x - x, o.y - y) < LEAST - 0.5) return true;
        const dx = Math.max(o.box.left - x, 0, x - o.box.right);
        const dy = Math.max(o.box.top - y, 0, y - o.box.bottom);
        return Math.hypot(dx, dy) < LEAST / 2 - 0.5;
      });
      const says = (e.textContent || e.getAttribute('aria-label') || e.title).trim().slice(0, 30);
      return near ? [`${e.tagName}.${e.className} ${says} ${box.width.toFixed(0)}x${box.height.toFixed(0)}`] : [];
    });
  }, within);
