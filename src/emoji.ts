const signs = new Intl.Segmenter('en', { granularity: 'grapheme' });
export const isEmoji = (text: string) =>
  text.length <= 16 &&
  [...signs.segment(text)].length === 1 &&
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})/u.test(text);
