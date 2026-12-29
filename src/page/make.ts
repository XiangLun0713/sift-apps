import { createElement, type ReactNode } from 'react';
import { tokens } from '../patch';
import type { Style } from './inline';

type Kid = ReactNode | Kid[];
type Props = Record<string, unknown> | null;
/** Makes an element. What it holds never changes place, so its parts need no keys. Text is always put in as text. */
export const el = (tag: string, props: Props, ...kids: Kid[]) =>
  createElement(tag, props, ...(kids.flat(9) as ReactNode[]));
export const cls = (className: string, tag = 'span') => ({ in: (...kids: Kid[]) => el(tag, { className }, ...kids) });

const UNSEEN = /([\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff])/;
const CALLED: Record<string, string> = {
  '\u00ad': 'soft hyphen',
  '\u200b': 'space without width',
  '\u202c': 'end of turned text',
  '\u202e': 'turns the text around',
};
/** Text, with a mark for each character that cannot be seen. One that turns text around then does nothing. */
export const seen = (text: string): Kid[] =>
  text.split(UNSEEN).map((t, i) => {
    if (i % 2 === 0) return t;
    const code = `U+${t.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
    const title = `${code}. You cannot see this character on GitHub.`;
    return el('span', { className: 'md-unseen', title }, CALLED[t] ?? code);
  });
/** Words that GitHub leaves out of the page, such as a comment. */
export const hidden = (raw: string) =>
  cls('md-hid').in(el('b', null, 'Not shown on GitHub'), ' ', seen(raw.replace(/^<!--\s*|\s*-->$/g, '')));

const hostOf = (href: string) => (URL.canParse(href) ? new URL(href).host : '');
/** A picture is only named. Loading it would tell its server that you read this PR. */
export function picture(href: string, words: string) {
  const host = hostOf(href);
  const why = host ? `Not loaded, because then ${host} would know that you read this PR.` : 'Look at it on GitHub.';
  return el(
    'span',
    { className: 'md-pic', title: `${href}\n${why}` },
    el('b', null, words || 'Picture'),
    ` picture, ${host || href}`,
  );
}

/** Only an address on the web can be opened. All else is told, but leads nowhere. */
export const link = (href: string, kids: Kid[]) =>
  /^https?:\/\//i.test(href)
    ? el('a', { href, title: href, target: '_blank', rel: 'noreferrer' }, kids)
    : el('span', { className: 'md-local', title: href }, kids);

/** Says where a link goes when that is news, or when its words name another place. */
export function address(a: Style, was: string | undefined, tone: Tone) {
  const named = a.words?.trim().match(/^(?:https?:\/\/)?([\w-]+(?:\.[\w-]+)+)(?:\/\S*)?$/)?.[1];
  const host = hostOf(a.href ?? '');
  const lies = !!named && !!host && named.replace(/^www\./, '') !== host.replace(/^www\./, '');
  if (was === undefined && !tone && !lies) return null;
  const short = (s = '') => s.replace(/^https?:\/\//, '');
  return el(
    'span',
    { className: `md-goes${lies ? ' lies' : ''}` },
    lies ? 'but goes to ' : 'goes to ',
    was === undefined ? null : [el('del', null, short(was)), ' '],
    was !== undefined || tone === 'ins' ? el('ins', null, short(a.href)) : short(a.href),
  );
}
export type Tone = 'ins' | 'del' | undefined;

const PLAIN = /^(?:sh|bash|shell|console|text|txt|front matter|md|markdown|)$/;
export const coloured = (text: string, lang: string): Kid[] =>
  PLAIN.test(lang)
    ? seen(text)
    : tokens(text).map((t) => (t.kind ? el('span', { className: t.kind }, seen(t.text)) : seen(t.text)));
