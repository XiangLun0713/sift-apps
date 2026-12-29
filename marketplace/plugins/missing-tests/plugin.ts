(pr) => {
  const code = pr.files.filter((f) => /\.tsx?$/.test(f.path) && !/test/.test(f.path));
  const tests = pr.files.filter((f) => /test/.test(f.path));
  return [
    { big: code.length, label: 'code files changed' },
    { big: tests.length, label: 'test files changed' },
    { text: code.length && !tests.length ? 'No test moved with this code.' : 'Nothing to chase.' },
  ];
};
