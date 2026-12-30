({
  fills: ['list', 'brief'],
  run: (pr) => {
    // Every machine has these, or a tool sets them by itself.
    const USUAL =
      /^(NODE_ENV|CI|HOME|USER|PATH|PWD|SHELL|TMPDIR|TEMP|LANG|TERM|PORT|DEBUG|DEV|PROD|MODE|SSR|BASE_URL|OUT_DIR|GITHUB_\w+|CARGO_\w+|npm_\w+)$/;
    const TESTS =
      /(^|\/)(__\w+__|tests?|e2e|fixtures?|scripts)\/|[._](test|spec)\.\w+$|_tests?\.\w+$|(^|\/)test_[^/]*$|\.config\.\w+$/;
    // The files that say which settings there are.
    const NAMES_THEM =
      /(^|\/)(\.env[^/]*|[^/]*\.(mdx?|ya?ml|toml|tf|tfvars|properties|env)|Dockerfile[^/]*|env\.d\.ts|app\.json)$/i;
    const READS =
      /(?:process\.env|import\.meta\.env|Bun\.env)(?:\.|\[["'])([A-Z][A-Z0-9_]+)|(?:Deno\.env\.get|\bgetenv|\bGetenv|LookupEnv|env::var(?:_os)?|\benv!|os\.environ(?:\.get)?|\bENV(?:\.fetch)?)\s*[([]\s*["']([A-Z][A-Z0-9_]+)|\$\{\{\s*(?:secrets|vars)\.([A-Z][A-Z0-9_]+)/g;
    const namesIn = (line: string) =>
      !/env|ENV|secrets|vars/.test(line) ? [] : [...line.matchAll(READS)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');

    const before = new Set(pr.files.flatMap((f) => f.removed.flatMap(namesIn)));
    const found = new Map<string, PluginAt>();
    for (const f of pr.files)
      if (!TESTS.test(f.path) && !/\.mdx?$/.test(f.path))
        for (const [i, line] of f.added.entries())
          for (const name of /^\s*(\/\/|\*|#(?!\[))/.test(line) ? [] : namesIn(line))
            if (!USUAL.test(name) && !before.has(name) && !found.has(name))
              found.set(name, { path: f.path, line: f.addedAt[i] ?? 0 });

    const told = (name: string, at: PluginAt) =>
      pr.files.some(
        (f) => f.path !== at.path && NAMES_THEM.test(f.path) && f.added.some((l) => l.split(/\W+/).includes(name)),
      );
    const all = [...found].map(([name, at]) => ({
      at,
      text: told(name, at)
        ? `New code reads ${name}. This pull request also names it where settings are kept.`
        : `New code reads ${name}. Is it set everywhere this will run?`,
    }));
    const more = all.length > 6 ? [{ text: `And ${all.length - 6} more settings.` }] : [];
    return { list: all.length ? ['new setting'] : [], brief: [...all.slice(0, 6), ...more] };
  },
});
