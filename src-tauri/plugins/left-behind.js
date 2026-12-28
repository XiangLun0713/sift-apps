({
  fills: ['code'],
  run: (pr) => {
    const words = [
      ['console.log', 'This prints to the console'],
      ['debugger', 'This stops the page'],
      ['TODO', 'This is not done yet'],
    ];
    const code = pr.files.flatMap((f) =>
      f.added.flatMap((line, i) => {
        const [, text] = words.find(([word]) => line.includes(word)) ?? [];
        return text ? [{ path: f.path, line: f.addedAt[i], text }] : [];
      }),
    );
    return { code: code.slice(0, 20) };
  },
});
