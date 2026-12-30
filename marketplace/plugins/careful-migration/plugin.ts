(() => {
  // For Postgres. What is said when a statement looks like `is`, unless it also looks like `not`.
  const RULES = [
    { is: /\bdrop\s+table\b|\btruncate\b/i, says: 'Data goes away here, and undoing this does not bring it back' },
    { is: /\bdrop\s+column\b/i, says: 'The version that still runs may ask for this column. Its data goes away' },
    { is: /\balter\s+(table|view|type|function)\b.*\brename\s+(column\b|to\b|\S+\s+to\b)/i, says: 'The version that still runs uses the old name' },
    { is: /\balter\s+(column\s+)?\S+\s+(set\s+data\s+)?type\b/i, says: 'Can write the whole table again, and block it' },
    {
      is: /\bcreate\s+(unique\s+)?index\b/i,
      not: /\bconcurrently\b/i,
      says: 'Nothing can be written until this index is built. CONCURRENTLY avoids that',
    },
    {
      is: /\badd\s+(constraint\s+\S+\s+)?(foreign\s+key|check)\b/i,
      not: /\bnot\s+valid\b/i,
      says: 'Checks every row while the table waits. NOT VALID first, then VALIDATE, avoids that',
    },
    {
      is: /\badd\s+(constraint\s+\S+\s+)?(unique|primary\s+key)\b/i,
      not: /\busing\s+index\b/i,
      says: 'Builds an index while the table is blocked. USING INDEX avoids that',
    },
    { is: /\bset\s+not\s+null\b/i, says: 'Reads every row while the table is blocked' },
    {
      is: /\badd\s+(column\s+)?(?!constraint)\S+\s[^,]*\bnot\s+null\b/i,
      not: /\bdefault\b|\bgenerated\b|serial\b/i,
      says: 'Fails when the table already has rows, because they have no value for it',
    },
    { is: /^\s*(update\b.*\bset|delete\s+from)\b/is, not: /\bwhere\b/i, says: 'Changes every row of the table' },
  ];
  const UNDO = /(^|[/._-])(down|rollback|undo|revert)([/._-]|$)/i;
  const name = (text = '') => text.replace(/["`]/g, '').replace(/^public\./i, '').toLowerCase();

  return {
    fills: ['list', 'code'],
    run: (pr) => {
      const code = pr.files
        .filter((f) => /\.sql$/i.test(f.path) && !UNDO.test(f.path))
        .flatMap((f) => {
          // The new lines as statements. Between two of them that are not neighbours, one ends.
          const parts = [{ text: '', line: 0 }];
          for (const [i, raw] of f.added.entries()) {
            const at = f.addedAt[i] ?? 0;
            if (i && at !== (f.addedAt[i - 1] ?? 0) + 1) parts.push({ text: '', line: 0 });
            for (const [n, piece] of raw.replace(/--.*$/, '').split(';').entries()) {
              if (n) parts.push({ text: '', line: 0 });
              const last = parts.at(-1);
              if (!last || !piece.trim()) continue;
              last.line ||= at;
              last.text += ` ${piece.trim()}`;
            }
          }
          // A table that is made here has no rows yet, and nobody uses it.
          const fresh = new Set(
            parts.map((p) => name(/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?([^\s(]+)/i.exec(p.text)?.[1])),
          );
          fresh.delete('');
          return parts.flatMap(({ text, line }) => {
            const table = /\b(?:alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?|\bon\s+(?:only\s+)?|update\s+)([^\s(]+)/i;
            if (!line || fresh.has(name(table.exec(text)?.[1]))) return [];
            return RULES.filter((r) => r.is.test(text) && !r.not?.test(text))
              .slice(0, 1)
              .map(({ says }) => ({ path: f.path, line, text: says }));
          });
        });
      return { list: code.length ? ['careful migration'] : [], code: code.slice(0, 20) };
    },
  };
})();
