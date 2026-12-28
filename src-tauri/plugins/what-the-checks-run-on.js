({
  fills: ['log'],
  run: (pr) => {
    const list = pr.files
      .map((f) => f.path)
      .filter((path) => /^\.github\/|(^|\/)(package\.json|[^/]*\.lock|[^/]*\.config\.\w+)$/.test(path));
    return { log: list.length ? [{ text: 'This PR also changes what the checks run on:' }, { list }] : [] };
  },
});
