({
  fills: ['code'],
  run: (pr) => {
    /** So many lines in a row count as a copy. */
    const ROW = 8;
    const LEFT_OUT =
      /(^|\/)(__\w+__|tests?|e2e|fixtures?|generated|dist|vendor|migrations?|locales?|i18n)\/|[._](test|spec|min|snap|d)\.\w+$|_tests?\.\w+$/;
    const CODE = /\.([cm]?[jt]sx?|vue|svelte|rs|go|py|rb|php|java|kts?|swift|mm?|cs|c|cc|cpp|dart|css|scss)$/;
    // A bracket alone, an import or a comment is the same everywhere.
    const TELLS = (text: string) => /\w.*\w/.test(text) && !/^(import|from|use|export \*|\/\/|\/?\*|#)/.test(text);

    const lines = pr.files
      .filter((f) => CODE.test(f.path) && !LEFT_OUT.test(f.path))
      .flatMap((f) =>
        f.added.flatMap((raw, i) => {
          const text = raw.trim();
          return text ? [{ path: f.path, line: f.addedAt[i] ?? 0, text, tells: TELLS(text) }] : [];
        }),
      );
    const seen = new Map<string, number>();
    const code: (PluginAt & { text: string; })[] = [];
    for (let i = 0; i + ROW <= lines.length; i++) {
      const row = lines.slice(i, i + ROW);
      if (row.some((l) => l.path !== row[0]?.path) || row.filter((l) => l.tells).length < ROW - 2) continue;
      const key = row.map((l) => l.text).join('\n');
      const first = seen.get(key);
      if (first === undefined) seen.set(key, i);
      else if (i >= first + ROW) {
        let long = ROW;
        while (
          i + long < lines.length &&
          first + long < i &&
          lines[i + long]?.text === lines[first + long]?.text &&
          lines[i + long]?.path === lines[i]?.path
        )
          long++;
        const [here, there] = [lines[i], lines[first]];
        if (here && there)
          code.push({ path: here.path, line: here.line, text: `${long} lines, the same as ${there.path}:${there.line}` });
        i += long - 1;
      }
    }
    return { code: code.slice(0, 20) };
  },
});
