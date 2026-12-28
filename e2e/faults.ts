import type { Page } from '@playwright/test';

/** Words and buttons in the brief, the code, the bar and the sections beside them that are cut off, or that lie over each other. */
export const faults = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const named = (e: Element) =>
      `${e.tagName} ${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 40)}`;
    for (const column of document.querySelectorAll('#mid, #code, #act, .placed')) {
      const edge = column.getBoundingClientRect().right + 1;
      for (const e of column.querySelectorAll('button, input, select, h1, h2, h3, p, li, .placed .sh > *'))
        if (e.getBoundingClientRect().right > edge) out.push(`cut off: ${named(e)}`);
      const words = (e: Element) => {
        const all = document.createRange();
        all.selectNodeContents(e);
        return all.getBoundingClientRect();
      };
      for (const e of column.querySelectorAll('#brief .facts > *, #brief .ways p, #brief h2'))
        if (words(e).right > edge) out.push(`cut off: ${named(e)}`);
      const facts = [...column.querySelectorAll('.facts > *')].map((e) => [e, words(e)] as const);
      for (const [i, [e, box]] of facts.entries()) {
        const next = facts[i + 1]?.[1];
        if (next && next.top < box.bottom && next.left < box.right) out.push(`over the next part: ${named(e)}`);
      }
      for (const e of column.querySelectorAll('.btn, .seg button'))
        if (e.scrollWidth > e.clientWidth + 1) out.push(`too narrow: ${named(e)}`);
      for (const head of column.querySelectorAll('.dh')) {
        const parts = [...head.children].map((e) => {
          const words = document.createRange();
          words.selectNodeContents(e);
          const seen = getComputedStyle(e).overflowX === 'visible' ? words : e;
          return [e, seen.getBoundingClientRect()] as const;
        });
        for (const [i, [e, box]] of parts.entries()) {
          const next = parts.slice(i + 1).find(([, b]) => b.width);
          if (box.width && next && box.right > next[1].left + 1) out.push(`over the next part: ${named(e)}`);
        }
      }
    }
    return out;
  });
