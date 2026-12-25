(pr) => [{ bars: pr.files.map((f) => [f.path.split('/').pop(), f.added.length + f.removed.length]) }];
