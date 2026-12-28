/**
 * What a paste may hold: text, tabs and new lines. An escape sequence could end the safe paste of a shell early and run
 * the rest, or tell the terminal to do something. What nobody can see goes too, and what turns the order of the text
 * around, or the question would show something else than what runs. The joiners stay inside a word that needs them.
 */
export const clean = (text: string) =>
  [
    ...text
      .replace(/\r\n?/g, '\n')
      .replace(/(?<!\P{ASCII})(?:\ufe0e|\ufe0f|\u200c|\u200d)|(?:\u200c|\u200d)(?!\P{ASCII})/gu, '')
      .replace(/(?!\u200c|\u200d|\ufe0e|\ufe0f)(?:\p{Default_Ignorable_Code_Point}|\u2028|\u2029)/gu, ''),
  ]
    .filter((c) => {
      const n = c.codePointAt(0)!;
      return c === '\n' || c === '\t' || (n >= 0x20 && (n < 0x7f || n > 0x9f));
    })
    .join('');

/** One return is enough: a shell without safe paste runs the line in front of it at once. */
export const asksFirst = (text: string) => text.includes('\n');
