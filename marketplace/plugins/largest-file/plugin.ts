({
  fills: ['brief'],
  run: (pr) => {
    const sizes = pr.files.map((f) => ({ path: f.path, line: f.addedAt[0], n: f.added.length + f.removed.length }));
    const [first] = sizes.toSorted((a, b) => b.n - a.n);
    if (!first || sizes.length < 2) return { brief: [] };
    const text = `${first.n} of the changed lines are in ${first.path}`;
    return { brief: [first.line ? { text, at: { path: first.path, line: first.line } } : { text }] };
  },
});
