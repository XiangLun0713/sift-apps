(() => {
  // Change this table as you like: a tag, and when a PR gets it. The first two that fit stand in the list, so the order
  // counts. The panel of this plugin shows all of them, and why.
  // What agents obey is no documentation, and neither is code in a docs folder.
  const DOCS =
    /^(?!(.*\/)?((AGENTS|CLAUDE)\.md$|\.(claude|agents)\/)).*(\.(mdx?|rst|adoc)|(^|\/)docs\/.*\.(txt|png|jpe?g|gif|svg|webp))$/;
  const TESTS =
    /(^|\/)(__tests?__|__mocks__|__snapshots__|tests?|e2e)\/|\.(test|spec)\.\w+$|_(tests?|spec)\.(go|py|rs|rb|exs)$|(^|\/)test_[^/]*\.py$|Tests?\.(swift|java|kt|cs)$/;
  const CODE = /(?<!\.d|\.config)\.([cm]?[jt]sx?|vue|svelte|rs|go|py|rb|php|java|kts?|swift|mm?|cs|c|cc|cpp|dart)$/;
  const TAGS = [
    { tag: 'big', linesOver: 500 },
    { tag: 'docs', only: DOCS },
    { tag: 'tests only', only: TESTS },
    // Some languages have their tests in the same file, so a new line like `orLine` counts as one too.
    { tag: 'no tests', code: CODE, without: TESTS, orLine: /#\[(\w+::)?test\b|#\[cfg\(test\)\]/ },
    { tag: 'database', files: /(^|\/)migrations?\/|\.(sql|prisma)$|(^|\/)(db|database)\/(.*\/)?schema\b/i },
    { tag: 'packages', files: /\.lockb?$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|go\.(mod|sum)|Package\.resolved)$/ },
    // With `line`, one of the changed lines has to look like this too: here a name with a version, but not its own.
    {
      tag: 'packages',
      files: /(^|\/)package\.json$/,
      line: /^\s*"(?!version")[^"]+":\s*"([~^<>=]*\d|\*|(workspace|npm|file|git)\b)/,
    },
    { tag: 'design', files: /\.(css|scss|sass|less|svg|png|jpe?g|webp|woff2?|ttf)$|\.tokens\.json$/i },
  ];
  // Written by a tool, so these count neither as lines nor as code.
  const MADE =
    /\.(lockb?|snap)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|go\.sum|generated\/.*|dist\/.*)$|\.min\.\w+$/;
  // GitHub names no more files than this.
  const MOST_FILES = 3000;

  return {
    fills: ['list', 'panel'],
    run: (pr) => {
      const allNamed = pr.files.length < MOST_FILES;
      const written = pr.files.filter((f) => !MADE.test(f.path));
      const shipped = pr.files.filter((f) => !TESTS.test(f.path) && !DOCS.test(f.path));
      const lines = written.reduce((n, f) => n + f.added.length + f.removed.length, 0);
      const largest = written.toSorted(
        (a, b) => b.added.length + b.removed.length - a.added.length - a.removed.length,
      )[0];

      /** Each row of the table with the files it is about, why, and whether missing lines leave it open. */
      const said = TAGS.map((t) => {
        if (t.linesOver !== undefined) {
          const fits = lines > t.linesOver;
          const unsure = !fits && written.some((f) => f.linesMissing);
          return {
            tag: t.tag,
            files: fits && largest ? [largest] : [],
            why: `${lines} changed lines, most of all in`,
            unsure,
          };
        }
        if (t.only) {
          const { only } = t;
          const fits = pr.files.every((f) => only.test(f.path));
          return {
            tag: t.tag,
            files: fits && allNamed ? pr.files : [],
            why: 'only this kind of file changes:',
            unsure: fits && !allNamed,
          };
        }
        if (t.code) {
          const { code, without, orLine } = t;
          const fresh = shipped.filter((f) => code.test(f.path) && !MADE.test(f.path) && f.added.some((l) => l.trim()));
          const tested = pr.files.some(
            (f) => (without.test(f.path) && f.added.length > 0) || f.added.some((l) => orLine.test(l)),
          );
          const unseen = written.filter((f) => f.linesMissing && (without.test(f.path) || code.test(f.path)));
          const open = !allNamed || unseen.length > 0;
          return {
            tag: t.tag,
            files: tested || open ? [] : fresh,
            why: 'there is new code, but no new line in a test:',
            unsure: !tested && open && (!allNamed || fresh.length > 0 || unseen.some((f) => !without.test(f.path))),
          };
        }
        const { files, line } = t;
        const named = shipped.filter((f) => files.test(f.path));
        const found = line ? named.filter((f) => [...f.added, ...f.removed].some((l) => line.test(l))) : named;
        return {
          tag: t.tag,
          files: found,
          why: 'changes',
          unsure: !found.length && (!allNamed || named.some((f) => f.linesMissing)),
        };
      });

      const given = said.filter(
        (s, i) => s.files.length && said.findIndex((o) => o.tag === s.tag && o.files.length) === i,
      );
      const tags = given.map((s) => s.tag);
      const unsure = [...new Set(said.filter((s) => s.unsure && !tags.includes(s.tag)).map((s) => s.tag))];
      const panel = given.map(({ tag, files, why }) => {
        const [first] = files;
        const more = files.length > 1 ? ` and ${files.length - 1} more` : '';
        const text = `${tag}: ${why} ${first?.path}${more}`;
        return first?.addedAt[0] ? { text, at: { path: first.path, line: first.addedAt[0] } } : { text };
      });
      const left = `GitHub left out a part of this PR, so these may be missing: ${unsure.join(', ')}`;
      return { list: tags.slice(0, 2), panel: unsure.length ? [...panel, { text: left }] : panel };
    },
  };
})();
