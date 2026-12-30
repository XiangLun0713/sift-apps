({
  fills: ['list', 'code'],
  run: (pr) => {
    // Whose actions you trust by their name alone.
    const TRUSTED = /^(actions|github)\//;
    // What anyone who opens a pull request, an issue or a comment can write.
    const THEIRS =
      /\$\{\{[^}]*\bgithub\.(head_ref|event\.[\w.*]*\b(title|body|message|name|email|label|ref|page_name|default_branch))\b[^}]*\}\}/;
    // One of your own is as safe as the rest of your code.
    const mine = `${pr.repo.split('/')[0]}/`;
    const say = (line: string) => {
      if (/^\s*#/.test(line)) return '';
      if (/^\s*(-\s*)?["']?pull_request_target\b|\bon:.*\bpull_request_target\b/.test(line))
        return 'Runs with your secrets, also for a pull request from a stranger';
      if (/^\s*permissions:\s*write-all/.test(line)) return 'May now change everything in the repository';
      const right = /^\s*([a-z-]+):\s*write\s*(#.*)?$/.exec(line)?.[1];
      if (right) return `May now write: ${right}`;
      // As a value of its own it is only text. In the middle of a command it is a part of the command.
      if (THEIRS.test(line) && (/^\s*(-\s*)?run:/.test(line) || !/^\s*(-\s*)?[\w-]+:\s/.test(line)))
        return 'A stranger can write this text, and here it becomes a part of a command';
      if (/\b(curl|wget)\b.*\|\s*(sudo\s+)?(ba|z)?sh\b/.test(line)) return 'Runs what it has just downloaded';
      const [, action = '', state = ''] = /^\s*(?:-\s*)?uses:\s*["']?([^\s"'#@]+)@([^\s"'#]+)/.exec(line) ?? [];
      if (action && !/^(\.|docker:)/.test(action) && !TRUSTED.test(action) && !action.startsWith(mine) && !/^[0-9a-f]{40}$/.test(state))
        return `${state} can become other code later. Only a full commit cannot`;
      if (/^\s*continue-on-error:\s*true/.test(line)) return 'When this fails, the check is green all the same';
      return '';
    };
    const code = pr.files
      .filter((f) => /(^|\/)(\.github\/workflows\/[^/]+|action)\.ya?ml$/.test(f.path))
      .flatMap((f) => {
        const before = new Set(f.removed.map((l) => l.trim()));
        return f.added.flatMap((line, i) => {
          const at = f.addedAt[i];
          const text = before.has(line.trim()) ? '' : say(line);
          return at && text ? [{ path: f.path, line: at, text }] : [];
        });
      });
    return { list: code.length ? ['workflow rights'] : [], code: code.slice(0, 20) };
  },
});
