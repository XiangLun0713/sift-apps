{
  fills: ['code'],
  run: (pr) => {
    const long = 140;
    const marks = pr.files.flatMap((file) =>
      file.added.flatMap((line, i) => {
        const at = file.addedAt[i];
        return line.length > long && at !== undefined
          ? [{ path: file.path, line: at, text: `${line.length} letters long` }]
          : [];
      }),
    );
    return { code: marks };
  },
}
