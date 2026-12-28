/** A part of a sentence. */
export type Span = { text: string } | { bold: string } | { code: string } | { link: string; to: string };
export type Block =
  | { heading: Span[] }
  | { words: Span[] }
  | { list: Span[][]; numbered: boolean }
  | { quote: Span[] }
  | { code: string };

/** The whole address as a browser reads it, so that letters from another alphabet show. Only for `https`. */
function address(to: string): string | null {
  try {
    const url = new URL(to);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const SPAN =
  /`([^`\n]{1,500})`|\*\*([^*\n]{1,500})\*\*|!\[([^\][\n]{0,200})\]\([^()\s]{0,500}\)|\[([^\][\n]{1,200})\]\(([^()\s]{1,500})\)|(https:\/\/[^\s<>()"'`]{1,500})/g;
export function toSpans(text: string): Span[] {
  const out: Span[] = [];
  let from = 0;
  const plain = (words: string) => {
    if (words) out.push({ text: words });
  };
  for (const m of text.matchAll(SPAN)) {
    const [all, code, bold, picture, name, to, bare] = m;
    plain(text.slice(from, m.index));
    from = m.index + all.length;
    // The sign that ends a sentence is not part of the address before it.
    const end = bare ? /[.,;:!?]*$/.exec(bare)![0] : '';
    const url = bare?.slice(0, bare.length - end.length);
    const href = address(to ?? url ?? '');
    if (code) out.push({ code });
    else if (bold) out.push({ bold });
    // No picture is loaded, but its words can still be read.
    else if (picture !== undefined) plain(picture);
    else if (href) {
      out.push({ link: name ?? url!, to: href });
      plain(end);
    } else plain(name ?? all);
  }
  plain(text.slice(from));
  return out;
}

const ITEM = /^\s{0,3}(?:[-*+]|(\d{1,3})[.)])\s+(\S.*)$/;
/**
 * What an owner wrote about an item, as a few plain forms: headings, words, lists, quotes and code. All else, also HTML,
 * stays the text it is. React draws it, so nothing in it can be more than words.
 */
export function toBlocks(text: string): Block[] {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const out: Block[] = [];
  let words: string[] = [];
  const end = () => {
    if (words.length) out.push({ words: toSpans(words.join(' ')) });
    words = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    const heading = /^#{1,6}\s+(\S.*)$/.exec(line)?.[1];
    const item = ITEM.exec(line);
    if (fence) {
      end();
      const code: string[] = [];
      while (++i < lines.length && !lines[i]!.trim().startsWith(fence)) code.push(lines[i]!);
      out.push({ code: code.join('\n') });
    } else if (heading) {
      end();
      out.push({ heading: toSpans(heading) });
    } else if (item) {
      end();
      const last = out.at(-1);
      const numbered = !!item[1];
      const row = toSpans(item[2]!);
      if (last && 'list' in last && last.numbered === numbered && lines[i - 1]?.trim()) last.list.push(row);
      else out.push({ list: [row], numbered });
    } else if (line.startsWith('>')) {
      end();
      out.push({ quote: toSpans(line.replace(/^>+\s?/, '')) });
    } else if (line.trim()) words.push(line.trim());
    else end();
  }
  end();
  return out;
}
