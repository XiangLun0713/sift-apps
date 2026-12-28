({
  fills: ['comments'],
  run: (pr) => {
    const file = pr.files.find((f) => /migration|schema|\.sql$/.test(f.path));
    if (!file) return { comments: [] };
    const text = 'This changes how data is stored. Ask how it is undone when it goes wrong.';
    return { comments: [file.addedAt[0] ? { text, at: { path: file.path, line: file.addedAt[0] } } : { text }] };
  },
});
