({
  fills: ['code'],
  run: (pr) => {
    const TESTS = /(^|\/)(__\w+__|tests?|e2e|fixtures?|scripts|bench(marks?)?)\/|[._](test|spec)\.\w+$|_tests?\.\w+$|(^|\/)test_[^/]*$/;
    // A comment inside says why nothing happens, and then this stays quiet too.
    const RULES = [
      { files: /\.([cm]?[jt]sx?|vue|svelte|java|kts?|cs|php|dart|swift)$/, is: /\bcatch\s*(\([^)]*\)|[\w\s]*)\s*\{\s*\}/ },
      { files: /\.([cm]?[jt]sx?|vue|svelte)$/, is: /\.catch\(\s*(\(\w*\)|\w+)\s*=>\s*(\{\s*\}|undefined|void 0|null)\s*\)/ },
      { files: /\.py$/, is: /^\s*except\b[^:]*:\s*(pass|\.\.\.)\s*$/ },
      { files: /\.rb$/, is: /\brescue\s+nil\b/ },
      { files: /\.go$/, is: /\bif\s+err\s*!=\s*nil\s*\{\s*\}/ },
    ];
    const code = pr.files
      .filter((f) => !TESTS.test(f.path))
      .flatMap((f) => {
        const rules = RULES.filter((r) => r.files.test(f.path));
        if (!rules.length) return [];
        return f.added.flatMap((line, i) => {
          const at = f.addedAt[i];
          if (!at || /^\s*(\/\/|\*|#)/.test(line)) return [];
          // The next lines too, as long as they are new and nothing stands between them.
          const below = [1, 2].map((n) => (f.addedAt[i + n] === at + n ? (f.added[i + n] ?? '').trim() : '\u0000'));
          const opens = /\b(catch|except|err)\b.*(\{|:)\s*$/.test(line);
          const near = opens ? [line, `${line.trim()} ${below[0]}`, `${line.trim()} ${below.join(' ')}`] : [line];
          const quiet = near.some((text) => rules.some((r) => r.is.test(text)));
          return quiet ? [{ path: f.path, line: at, text: 'When this fails, nobody hears of it' }] : [];
        });
      });
    return { code: code.slice(0, 20) };
  },
});
