/** A folder can be named so that it reads as another one. What you cannot see is written out. */
export const seen = (folder: string) =>
  folder.replace(
    /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
    (c) => `[U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}]`,
  );
