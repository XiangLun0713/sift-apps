(pr) => [{ bars: pr.files.map((f) => [f.path.split('/').pop() ?? f.path, f.added.length + f.removed.length]) }];
