({
  fills: ['list', 'code'],
  run: (pr) => {
    // Emoji, and scripts that need a joiner between their letters, use some of these as they should.
    const FINE =
      /[\p{Extended_Pictographic}\p{Emoji_Modifier}\d#*][\ufe0e\ufe0f\u200d\u20e3\p{Emoji_Modifier}\u{e0020}-\u{e007f}]+|(?<=[^\P{L}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]|\p{M})[\u200c\u200d]/gu;
    const TURNS = /[\u202a-\u202e\u2066-\u2069]/;
    const UNSEEN = /[\p{Cf}\u034f\u115f\u1160\u3164\uffa0\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/gu;
    // Cyrillic and Greek letters that look like a Latin one, right beside a Latin one.
    const TWIN = '[асԁеһіјорԛѕухАВЕНІЈКМОРЅТХνοΑΒΕΖΗΙΚΜΝΟΡΤΥΧ]';
    const ALIKE = new RegExp(`[A-Za-z]${TWIN}|${TWIN}[A-Za-z]`);

    const about = (line: string, first: boolean) => {
      const text = (first ? line.replace(/^\ufeff/, '') : line).replace(FINE, '');
      if (TURNS.test(text)) return 'A hidden letter here changes the order in which you see the others';
      const n = text.match(UNSEEN)?.length ?? 0;
      if (n > 9) return `${n} letters here that nobody can see. So many can hold a program`;
      if (n) return n === 1 ? 'One letter here that nobody can see' : `${n} letters here that nobody can see`;
      return ALIKE.test(text) ? 'A letter here looks like another one, and is not' : '';
    };
    const code = pr.files.flatMap((f) =>
      f.added.flatMap((line, i) => {
        const at = f.addedAt[i];
        const text = at ? about(line, at === 1) : '';
        return at && text ? [{ path: f.path, line: at, text }] : [];
      }),
    );
    return { list: code.length ? ['hidden letters'] : [], code: code.slice(0, 20) };
  },
});
