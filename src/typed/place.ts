type Spot = { left: number; top: number; bottom: number };

/** The line that holds this place, and how far into it the place is. */
function lineAt(text: string, at: number): [row: number, column: number] {
  const before = text.slice(0, at).split('\n');
  return [before.length - 1, before.at(-1)!.length];
}

/** Where a place in a line stands. Null for a line that is not drawn yet. */
function spotIn(line: Element | undefined, column: number): Spot | null {
  if (!line) return null;
  const { left, top, bottom } = line.getBoundingClientRect();
  if (!column) return { left, top, bottom };
  const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  // The end of the letter before it, because a line end has no place of its own.
  let rest = column - 1;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const size = n.nodeValue!.length;
    if (rest < size) {
      const range = document.createRange();
      range.setStart(n, rest);
      range.setEnd(n, rest + 1);
      return { left: range.getBoundingClientRect().right, top, bottom };
    }
    rest -= size;
  }
  return { left, top, bottom };
}

/** Where a place in the text stands in the window. The text box itself cannot say, so the same text under it does. */
export function spotOf(layer: Element, text: string, at: number): Spot {
  const [row, column] = lineAt(text, at);
  return spotIn(layer.children[row], column) ?? layer.getBoundingClientRect();
}

/** The letter under the pointer, or null beside the text. */
export function letterAt(layer: Element, text: string, x: number, y: number): number | null {
  const all = layer.getBoundingClientRect();
  const first = layer.firstElementChild?.getBoundingClientRect();
  if (!first || y < first.top || y > all.bottom) return null;
  const row = Math.floor((y - first.top) / first.height);
  const lines = text.split('\n');
  const [line, drawn] = [lines[row], layer.children[row]];
  if (line === undefined || !drawn) return null;
  const left = (column: number) => spotIn(drawn, column)!.left;
  let [low, end] = [0, line.length];
  if (x < left(0) || x > left(end)) return null;
  while (end - low > 1) {
    const middle = (low + end) >> 1;
    if (left(middle) <= x) low = middle;
    else end = middle;
  }
  return lines.slice(0, row).reduce((n, l) => n + l.length + 1, low);
}
