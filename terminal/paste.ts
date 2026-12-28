/**
 * What a paste may hold: text, tabs and new lines. An escape sequence could end the safe paste of a shell early and run
 * the rest, or tell the terminal to do something.
 */
export const clean = (text: string) =>
  [...text.replace(/\r\n?/g, '\n')]
    .filter((c) => {
      const n = c.codePointAt(0)!;
      return c === '\n' || c === '\t' || (n >= 0x20 && (n < 0x7f || n > 0x9f));
    })
    .join('');

/** One return is enough: a shell without safe paste runs the line in front of it at once. */
export const asksFirst = (text: string) => text.includes('\n');
