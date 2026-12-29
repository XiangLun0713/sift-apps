({
  fills: ['list'],
  run: (pr) => {
    const code = pr.files.some((f) => /\.tsx?$/.test(f.path) && !/test|spec/.test(f.path));
    const tests = pr.files.some((f) => /test|spec/.test(f.path));
    return { list: code && !tests ? ['no tests'] : [] };
  },
});
