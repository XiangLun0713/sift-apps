(pr) => {
  const hits = pr.files.flatMap((f) => f.added.filter((l) => l.includes('Date.now')).map((l) => l.trim()));
  return hits.length
    ? [{ big: hits.length, label: 'lines trust this clock' }, { list: hits }]
    : [{ text: 'No clocks here.' }];
};
