({
  fills: ['code'],
  run: (pr) => {
    const words = [
      { word: 'console.log', text: 'This prints to the console' },
      { word: 'debugger', text: 'This stops the page' },
      { word: 'TODO', text: 'This is not done yet' },
    ];
    const code = pr.files.flatMap((f) =>
      f.added.flatMap((line, i) => {
        const at = f.addedAt[i];
        const text = words.find(({ word }) => line.includes(word))?.text;
        return at && text ? [{ path: f.path, line: at, text }] : [];
      }),
    );
    return { code: code.slice(0, 20) };
  },
});
