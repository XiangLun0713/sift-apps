({
  fills: ['list', 'brief'],
  run: (pr) => {
    const LANGUAGE = /(?<=^|[/._-])([a-z]{2}(?:[-_](?:[A-Z]{2}|r[A-Z]{2}|Han[st]|[a-z]{2}))?)(?=[/.]|$)/g;
    const WORDS = /(^|\/)(locales?|i18n|l10n|langs?|languages?|messages|translations?)\/.*\.(json|ya?ml|arb|po)$|\.arb$/i;
    const APPLE = /([\w-]+)\.lproj\/.*\.strings$/;
    const ANDROID = /\/values(?:-([\w-]+))?\/strings\.xml$/;
    /** Which language a file is in, and what the same file is called for all of them. */
    const place = (path: string) => {
      const apple = APPLE.exec(path);
      if (apple) return { language: apple[1] ?? '', family: path.replace(APPLE, '') };
      const android = ANDROID.exec(path);
      if (android) return { language: android[1] ?? 'the first language', family: path.replace(ANDROID, '') };
      const last = WORDS.test(path) ? [...path.matchAll(LANGUAGE)].at(-1) : undefined;
      if (!last) return null;
      const end = last.index + last[0].length;
      return { language: last[0], family: `${path.slice(0, last.index)}*${path.slice(end)}` };
    };
    const keys = (lines: string[]) =>
      lines.flatMap(
        (l) =>
          /^\s*"([^"@][^"]*)"\s*[:=]\s*"/.exec(l)?.[1] ??
          /<string\s+name="([^"]+)"/.exec(l)?.[1] ??
          /^\s*([\w.-]+):\s+\S/.exec(l)?.[1] ??
          /^msgid\s+"(.+)"/.exec(l)?.[1] ??
          [],
      );

    const all = pr.files.flatMap((f) => {
      const at = place(f.path);
      return at && !f.linesMissing ? [{ ...at, f, added: new Set(keys(f.added)), removed: new Set(keys(f.removed)) }] : [];
    });
    const brief = [...Map.groupBy(all, (a) => a.family).values()].flatMap((same) => {
      const touched = new Set(same.flatMap((a) => [...a.added]));
      const missing = [...touched].filter((k) => !same.every((a) => a.added.has(k)) || same.length === 1);
      if (!missing.length) return [];
      // Those that the same languages have make one sentence.
      const alike = Map.groupBy(missing, (k) => same.filter((a) => a.added.has(k)).map((a) => a.language).join(', '));
      return [...alike].flatMap(([languages, [first = '', ...rest]]) => {
        const one = same.find((a) => a.added.has(first));
        if (!one) return [];
        const i = one.f.added.findIndex((l) => keys([l])[0] === first);
        const how = one.removed.has(first) ? 'changed' : 'new';
        const others = same.filter((a) => !a.added.has(first)).map((a) => a.language);
        const [more, are] = rest.length ? [` and ${rest.length} more`, 'are'] : ['', 'is'];
        const where = others.length ? `, but not in ${others.join(', ')}.` : '. No other language is in this pull request.';
        const text = `“${first}”${more} ${are} ${how} in ${languages}${where}`;
        return [{ text, at: { path: one.f.path, line: one.f.addedAt[i] ?? 1 } }];
      });
    });
    return { list: brief.length ? ['no translation'] : [], brief: brief.slice(0, 5) };
  },
});
