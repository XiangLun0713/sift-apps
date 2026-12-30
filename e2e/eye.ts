import type { Page } from '@playwright/test';
import { small } from './targets';

/**
 * What a careful look at the interface finds, as far as a machine can tell. Every story of the design book and every
 * main screen goes past it, so a new part is looked at without a test of its own. Each part says what is wrong.
 */
/** WCAG 2.2, level AA. DESIGN.md asks it of all text, whatever its size. */
export const READS = 4.5;

/**
 * The contrast of every word in these, with all that lies under it and every see-through layer around it. `behind` is
 * what shines through where nothing is painted.
 */
export const contrasts = (page: Page, within: string, behind: number[] = []) =>
  page.evaluate(
    ([where, shines]) => {
      type Rgb = [number, number, number];
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const known = new Map<string, [Rgb, number]>();
      const read = (css: string) => {
        const had = known.get(css);
        if (had) return had;
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = css;
        pen.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
        const made: [Rgb, number] = [[r!, g!, b!], a! / 255];
        known.set(css, made);
        return made;
      };
      const mix = (top: Rgb, part: number, below: Rgb) => top.map((n, i) => n * part + below[i]! * (1 - part)) as Rgb;
      const light = (c: Rgb) => {
        const [r, g, b] = c.map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      /** One point of the screen, from the outermost element in. A see-through element fades all that is in it. */
      const paint = (chain: CSSStyleDeclaration[], ink: string | null, below: Rgb): Rgb => {
        const [own, ...rest] = chain;
        if (!own) return ink ? mix(...read(ink), below) : below;
        return mix(paint(rest, ink, mix(...read(own.backgroundColor), below)), Number(own.opacity), below);
      };
      const all: { ratio: number; text: string }[] = [];
      const look = (e: Element, ink: string, text: string) => {
        // What is off has no contrast to reach.
        if (e.closest(':disabled, [aria-disabled=true], [inert]')) return;
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return;
        const chain: CSSStyleDeclaration[] = [];
        for (let up: Element | null = e; up; up = up.parentElement) {
          const s = getComputedStyle(up);
          if (shines.length && up === document.body) break;
          chain.unshift(s);
          // A picture or a gradient under the words has more than one colour, so nothing can be said.
          if (s.backgroundImage !== 'none' && !shines.length) return;
          if (read(s.backgroundColor)[1] === 1 && s.opacity === '1' && !shines.length) {
            // Nothing below it shows, unless something around it is see-through.
            let faded = false;
            for (let out = up.parentElement; out; out = out.parentElement)
              faded ||= getComputedStyle(out).opacity !== '1';
            if (!faded) break;
          }
        }
        const base = shines.length ? shines : [document.documentElement.dataset.theme === 'dark' ? 0 : 255];
        const ratios = base.map((n) => {
          const [a, b] = [paint(chain, ink, [n, n, n]), paint(chain, null, [n, n, n])].map(light);
          return (Math.max(a!, b!) + 0.05) / (Math.min(a!, b!) + 0.05);
        });
        all.push({ ratio: Math.min(...ratios), text: `${e.tagName}.${String(e.className)} “${text.slice(0, 40)}”` });
      };
      for (const root of document.querySelectorAll(where)) {
        const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (words.nextNode()) {
          const text = words.currentNode.textContent!.trim();
          const e = words.currentNode.parentElement!;
          if (text) look(e, getComputedStyle(e).color, text);
        }
      }
      return all;
    },
    [within, behind] as const,
  );

/** Text that is too pale to read. */
export const pale = async (page: Page, within = 'body') =>
  (await contrasts(page, within))
    .filter(({ ratio }) => ratio < READS)
    .map(({ ratio, text }) => `too pale, ${ratio.toFixed(1)}: ${text}`);

/** What can be pressed or filled in and has no name, so nobody can say what it is without seeing it. */
export const nameless = (page: Page, within = 'body') =>
  page.evaluate((where) => {
    const says = (e: Element): boolean =>
      !!e.getAttribute('aria-label')?.trim() ||
      !!e.getAttribute('title')?.trim() ||
      (e.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .some((id) => !!document.getElementById(id)?.textContent.trim()) ||
      (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement
        ? [...(e.labels ?? [])].some((l) => !!l.textContent.trim())
        : !!(e.textContent ?? '').trim() || [...e.querySelectorAll('img[alt], svg[aria-label]')].length > 0);
    return [...document.querySelectorAll(where)]
      .flatMap((root) => [
        ...root.querySelectorAll(
          'button, a[href], input, select, textarea, summary, [role=button], dialog, [role=menu]',
        ),
      ])
      .filter((e) => e.checkVisibility() && !e.closest('[aria-hidden=true]') && !e.matches(':disabled') && !says(e))
      .map((e) => `no name: ${e.outerHTML.slice(0, 100)}`);
  }, within);

/** Goes to everything the keyboard can reach, and tells where no ring shows, or where a box around it cuts the ring off. */
export async function rings(page: Page, within = 'body') {
  // After a click a browser shows no ring. A key that does nothing by itself brings it back.
  await page.keyboard.press('Shift');
  return page.evaluate((where) => {
    const out: string[] = [];
    const before = document.activeElement as HTMLElement | null;
    const all = [...document.querySelectorAll(where)].flatMap((root) => [
      ...root.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary, [tabindex="0"]'),
    ]);
    /** The ring may be on the element, on what stands around it, or on what it lies over. */
    const look = (e: Element) =>
      [e, e.parentElement, e.parentElement?.parentElement, e.nextElementSibling]
        .flatMap((x) =>
          x ? [getComputedStyle(x), getComputedStyle(x, '::before'), getComputedStyle(x, '::after')] : [],
        )
        .map((s) =>
          [
            s.outlineStyle === 'none' ? '' : s.outline,
            s.border,
            s.boxShadow,
            s.background,
            s.opacity,
            s.clipPath,
          ].join(),
        )
        .join();
    for (const e of all) {
      if (!e.checkVisibility() || e.matches(':disabled') || e.closest('[inert]')) continue;
      // A ring around several would still be there from the one before.
      (document.activeElement as HTMLElement | null)?.blur();
      const rest = look(e);
      e.focus({ focusVisible: true } as FocusOptions);
      if (document.activeElement !== e) continue;
      const named = `${e.tagName}.${String(e.className)} “${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 30)}”`;
      const s = getComputedStyle(e);
      const wide = s.outlineStyle === 'none' ? 0 : Number.parseFloat(s.outlineWidth);
      if (!wide || s.opacity === '0') {
        // A box to write in shows a cursor of its own.
        if (look(e) === rest && !e.matches('input, textarea')) out.push(`no ring: ${named}`);
        continue;
      }
      const reach = wide + Number.parseFloat(s.outlineOffset);
      const box = e.getBoundingClientRect();
      // What stands outside a box that scrolls never cuts off what is in it.
      const scrolled = { x: false, y: false };
      const cut = { left: 0, top: 0, right: 0, bottom: 0 };
      for (let up = e.parentElement; up; up = up.parentElement) {
        const u = getComputedStyle(up);
        const hides = (way: string) => way !== 'visible';
        if (up === document.body) break;
        const at = up.getBoundingClientRect();
        // What can still be scrolled into sight is not cut off, so places are counted from where the content begins.
        const left = box.left - at.left - up.clientLeft + up.scrollLeft;
        const top = box.top - at.top - up.clientTop + up.scrollTop;
        if (hides(u.overflowX) && !scrolled.x) {
          scrolled.x = u.overflowX !== 'hidden' && up.scrollWidth > up.clientWidth;
          cut.left = Math.max(cut.left, reach - left);
          cut.right = Math.max(cut.right, left + box.width + reach - Math.max(up.scrollWidth, up.clientWidth));
        }
        if (hides(u.overflowY) && !scrolled.y) {
          scrolled.y = u.overflowY !== 'hidden' && up.scrollHeight > up.clientHeight;
          cut.top = Math.max(cut.top, reach - top);
          cut.bottom = Math.max(cut.bottom, top + box.height + reach - Math.max(up.scrollHeight, up.clientHeight));
        }
        if (u.position === 'fixed') break;
      }
      const sides = Object.entries(cut).filter(([, n]) => n > wide / 2);
      if (sides.length)
        out.push(`ring cut off (${sides.map(([k, n]) => `${k} ${n.toFixed(1)}`).join(', ')}): ${named}`);
    }
    before?.focus();
    return out;
  }, within);
}

/** How far the ground of the choice that is on stands from the others. In the dark, light eyes less, so it takes more. */
const STANDS_OUT = { light: 1.1, dark: 1.4 };

/** Of a few choices side by side, the one that is on must show it by its ground, and not only by a paler word beside it. */
export const choices = (page: Page, within = 'body') =>
  page.evaluate(
    ([where, least]) => {
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const ground = (e: Element) => {
        const layers: string[] = [];
        for (let up: Element | null = e; up; up = up.parentElement)
          layers.unshift(getComputedStyle(up).backgroundColor);
        pen.clearRect(0, 0, 1, 1);
        for (const c of layers) {
          pen.fillStyle = c;
          pen.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((n) =>
          n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const needs = least[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'];
      return [...document.querySelectorAll(where)].flatMap((root) =>
        [...root.querySelectorAll('.seg')].flatMap((group) => {
          const all = [...group.querySelectorAll('button')].filter((b) => b.checkVisibility());
          const on = all.find((b) => b.ariaPressed === 'true');
          const off = all.find((b) => b.ariaPressed !== 'true');
          if (!on || !off) return [];
          const [a, b] = [ground(on), ground(off)];
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          return ratio < needs
            ? [`hard to see which is on, ${ratio.toFixed(2)}: ${group.textContent.slice(0, 40)}`]
            : [];
        }),
      );
    },
    [within, STANDS_OUT] as const,
  );

/** Words with a sign in them that only code should have, a number that does not fit its word, and headings that leave out a level. */
export const written = (page: Page, within = 'body') =>
  page.evaluate((where) => {
    const out: string[] = [];
    for (const root of document.querySelectorAll(where)) {
      const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const e = words.currentNode.parentElement!;
        if (e.closest('pre, code, textarea, .l2, .mono') || !e.checkVisibility()) continue;
        const text = words.currentNode.textContent!;
        if (text.includes('`')) out.push(`a raw backtick: ${text.trim().slice(0, 60)}`);
      }
      for (const e of root.querySelectorAll<HTMLElement>('p, li, h1, h2, h3, button, span, td')) {
        if (!e.checkVisibility() || e.closest('pre, code, .l2')) continue;
        const one = /(?:^|\s)1 (?!is |was |has |less |does |yes )[a-z]+s\b/.exec(e.innerText);
        if (one) out.push(`one of many: “${one[0].trim()}” in ${e.innerText.slice(0, 60)}`);
      }
      const levels = [...root.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter((e) => e.checkVisibility());
      for (const [i, e] of levels.entries()) {
        const [was, now] = [levels[i - 1], e].map((h) => Number(h?.tagName[1] ?? 0));
        if (was && now! > was + 1) out.push(`from h${was} to h${now}: ${e.textContent.slice(0, 40)}`);
      }
    }
    return [...new Set(out)];
  }, within);

/** All of it at once. */
export async function eye(page: Page, within = 'body') {
  const found: string[] = [];
  // What changes slowly has not changed yet when it is looked at.
  const still = await page.addStyleTag({
    content: '*, ::before, ::after { transition: none !important; animation: none !important }',
  });
  for (const look of [pale, nameless, choices, written, rings]) found.push(...(await look(page, within)));
  found.push(...(await small(page, within)).map((what) => `too small to press: ${what}`));
  await still.evaluate((e) => (e as Element).remove());
  return found;
}
