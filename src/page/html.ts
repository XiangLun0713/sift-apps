import type { ReactNode } from 'react';
import { address, cls, el, hidden, link, picture, seen } from './make';

/** The only tags that are made again. None of them can load or run anything, and none of their settings are taken over. */
const KEEP = new Set(
  'p div center span h1 h2 h3 h4 h5 h6 b strong i em u s small kbd sub sup br hr ul ol li dl dt dd table thead tbody tr td th code pre blockquote'.split(
    ' ',
  ),
);
const HIDING = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0(?!\.)/i;

function walk(n: Node): ReactNode[] {
  if (n.nodeType === Node.TEXT_NODE) return [cls('md-text').in(seen(n.textContent ?? ''))];
  if (n.nodeType === Node.COMMENT_NODE) return [hidden(n.textContent ?? '')];
  if (!(n instanceof Element)) return [];
  const tag = n.localName;
  const kids = () => [...n.childNodes].flatMap(walk);
  if (tag === 'img') return [picture(n.getAttribute('src') ?? '', n.getAttribute('alt') ?? '')];
  if (tag === 'source') return [];
  if (tag === 'picture' || tag === 'details') return kids();
  if (tag === 'summary')
    return [cls('md-fold', 'p').in(el('b', null, kids()), ' ', el('small', null, 'folded on GitHub, open here'))];
  if (n.hasAttribute('hidden') || HIDING.test(n.getAttribute('style') ?? ''))
    return [cls('md-hid').in(el('b', null, 'Hidden in the file'), ' ', kids())];
  if (tag === 'a') {
    const a = { tag, href: n.getAttribute('href') ?? '', words: n.textContent ?? '' };
    return a.href ? [link(a.href, kids()), address(a, undefined, undefined)] : kids();
  }
  if (!KEEP.has(tag)) return [cls('md-hid').in(el('b', null, `Left out: <${tag}>`), ' ', seen(n.outerHTML))];
  if (tag === 'br' || tag === 'hr') return [el(tag, null)];
  return [el(tag, n.getAttribute('align') === 'center' ? { className: 'md-mid' } : null, kids())];
}

/** HTML inside a document. It is read in a document of its own, which is never on the page, and what is safe is made anew. */
export function html(raw: string) {
  const end = raw.trim().match(/^(?:<\/(\w+)>\s*)+$/)?.[1];
  if (end) return cls('md-says', 'p').in(end === 'details' ? 'End of the folded part' : `End of <${end}>`);
  const { head, body } = new DOMParser().parseFromString(`<!DOCTYPE html><body>${raw}`, 'text/html');
  return el('div', null, [...head.childNodes, ...body.childNodes].flatMap(walk));
}
