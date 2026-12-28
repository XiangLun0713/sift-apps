export const LONGEST_SVG = 4096;

/** The only parts and attributes a drawing may have. So nothing in it can run, move, load or lead anywhere. */
const PARTS = new Set(
  'svg g path circle ellipse rect line polyline polygon defs linearGradient radialGradient stop clipPath mask title'.split(
    ' ',
  ),
);
const ATTRIBUTES = new Set(
  (
    'xmlns viewBox width height x y x1 y1 x2 y2 cx cy r rx ry fx fy d points id transform offset role ' +
    'fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit ' +
    'stroke-dasharray stroke-dashoffset opacity clip-path clip-rule mask stop-color stop-opacity color ' +
    'gradientUnits gradientTransform spreadMethod clipPathUnits maskUnits maskContentUnits preserveAspectRatio'
  ).split(' '),
);
const PART = /<(\/?)([A-Za-z]+)((?:\s+[A-Za-z][\w:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
const ATTRIBUTE = /([A-Za-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Why a drawing cannot be an icon, or nothing when it can. What is not known to be harmless is refused. */
export function svgFault(svg: string): string | null {
  if (new TextEncoder().encode(svg).length > LONGEST_SVG) return 'The icon is over 4 KB';
  const text = svg.trim();
  const open: string[] = [];
  let at = 0;
  while (at < text.length) {
    if (text[at] !== '<') {
      const end = text.indexOf('<', at);
      const words = text.slice(at, end < 0 ? text.length : end);
      if (words.trim() && (open.at(-1) !== 'title' || words.includes('&')))
        return 'The icon has text outside its title, or a sign that starts with “&”';
      at += words.length;
      continue;
    }
    PART.lastIndex = at;
    const part = PART.exec(text);
    if (!part) return 'The icon has a part that Sift cannot read, such as a comment or a declaration';
    const [all, closes, name = '', attributes = '', alone] = part;
    if (!PARTS.has(name)) return `The icon has <${name}>, which an icon cannot have`;
    if (!open.length && (at > 0 || name !== 'svg')) return 'The icon has to be one <svg>';
    if (closes) {
      if (attributes || alone || open.pop() !== name) return 'The icon has parts that are not closed in order';
    } else {
      for (const [, key = '', one, two] of attributes.matchAll(ATTRIBUTE)) {
        const value = one ?? two ?? '';
        if (!ATTRIBUTES.has(key)) return `The icon has “${key}”, which an icon cannot have`;
        if (key === 'xmlns' ? value !== 'http://www.w3.org/2000/svg' : /[&\\]|:/.test(value) || !local(value))
          return `The icon has a “${key}” that leads out of it`;
      }
      if (!alone) open.push(name);
      else if (!open.length) return 'The icon is empty';
    }
    at += all.length;
  }
  if (open.length || !text) return 'The icon has parts that are not closed in order';
  // Without it, a picture is not drawn.
  return /^<svg[^>]*\sxmlns=/.test(text) ? null : 'The icon needs xmlns="http://www.w3.org/2000/svg"';
}
/** `url(…)` may only name another part of the same drawing. */
const local = (value: string) => !/url\s*\(/i.test(value.replaceAll(/url\(#[\w-]+\)/g, ''));
