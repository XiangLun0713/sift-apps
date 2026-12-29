(() => {
  // It says only what stands in the changed lines. It has no network, so it never says that a package is safe.
  // GitHub names no more files than this.
  const MOST_FILES = 3000;
  /** So many things to look at have a line of their own, which leads to the place. */
  const MOST_NOTES = 7;
  /** A longer line was written by a tool, and reading it could take too long. */
  const LONGEST = 2000;
  const COPIED = /(^|\/)(node_modules|vendor)\//;
  const USUAL =
    /^(registry\.npmjs\.org|registry\.yarnpkg\.com|index\.crates\.io|github\.com\/rust-lang\/crates\.io-index|pypi\.org|files\.pythonhosted\.org|repo1?\.maven\.(apache\.)?org|plugins\.gradle\.org|services\.gradle\.org|dl\.google\.com|maven\.google\.com)(\/|$)/;
  /** Where an address leads, without a name or a key that may stand in it. */
  const place = (address = '', whole = false) => {
    const at = address
      .replace(/\\/g, '')
      .replace(/^(github|gitlab|bitbucket):(?!\/)/, '$1.com/')
      .replace(/^[a-z+]*:?\/\//i, '')
      .replace(/^[^/]*@/, '')
      .replace(/[?#].*$/, '')
      .replace(/(\/[^/@]+)@[^/]*$/, '$1')
      .replace(/\.git$/, '');
    const isCode = /^git|\.git\b|^\w*:\/\/(github|gitlab|bitbucket)\./.test(address);
    return whole || isCode || USUAL.test(at) ? at : at.replace(/\/.*$/, '');
  };
  /** The same as a version. Which state of the code it takes stands behind a # or, for Python, an @. */
  const from = (address = '', state = '') => {
    const at = state || (/#(?!egg=)(?:semver:)?([^&]+)$|[^/:]\/[^/@]+@([^/#]+)(?:#.*)?$/.exec(address)?.slice(1).join('') ?? '');
    return `from ${place(address, true)}${at && ` at ${at}`}`;
  };

  // One version, and what npm takes: several of them, such as ">=1.2 <2" or "^1 || ^2".
  const ONE = '(?:[~^=]|[<>]=?)?\\s?v?(?:\\d{1,3}|\\d+(?:\\.(?:\\d+|[x*]))+)(?:[-+][\\w.+-]+)?';
  const RANGE = new RegExp(`^${ONE}(?:(?: \\|\\| | - | |\\|\\|)${ONE})*$`);
  const NPM_WORD = /^(\*|x|latest|next|canary|beta|workspace:.*|catalog:.*|npm:.*|file:.*|link:.*|portal:.*)$/;
  const ELSEWHERE = /^(git[+:@]|https?:|ssh:|github:|gitlab:|bitbucket:|[\w.-]+\/[\w.-]+#)/;
  const NOT_NPM =
    /^(version|node|npm|bun|pnpm|yarn|vscode|packageManager|url|homepage|repository|bugs|funding|author|license|registry)$/;
  const npm = (name = '', value = '') => {
    if (NOT_NPM.test(name) || !/^(@[\w.~-]+\/)?[\w.~-]+$/.test(name)) return [];
    if (ELSEWHERE.test(value)) return [[name, from(/^[\w.-]+\/[\w.-]+#/.test(value) ? `github:${value}` : value)]];
    return RANGE.test(value) || NPM_WORD.test(value) ? [[name, value]] : [];
  };

  const NOT_TOML =
    /^(version|edition|rust-version|resolver|name|license|authors|description|documentation|homepage|repository|readme|keywords|categories|publish|include|exclude|lints|python|python-version|requires-python)$/;
  /** What stands in the braces of a TOML line, as a version. */
  const table = (inside = '') => {
    const git = /\bgit\s*=\s*"([^"]+)"/.exec(inside)?.[1];
    if (git) return from(git, /\b(?:tag|rev|branch)\s*=\s*"([^"]+)"/.exec(inside)?.[1]);
    const version = /\bversion\s*=\s*"([^"]+)"/.exec(inside)?.[1];
    if (version) return version;
    if (/\bworkspace\s*=\s*true/.test(inside)) return 'as the workspace says';
    return /\bpath\s*=\s*"/.test(inside) ? 'from a folder here' : undefined;
  };
  /** A line such as `serde = "1.0"` or `serde = { version = "1.0" }`. */
  const toml = (line = '', before = '', plain = /./) => {
    const [, name = '', value, inside] = /^\s*"?([\w.-]+)"?\s*=\s*(?:"([^"]*)"|\{(.*)\})/.exec(line) ?? [];
    // Below a head such as [dependencies.serde], which has to be new too, or else nothing says whose version it is.
    const head = /dependencies\."?([\w-]+)"?\]/.exec(before)?.[1];
    if (head && name === 'version' && value) return [[head, value]];
    const shared = /^\s*([\w-]+)\.workspace\s*=\s*true/.exec(line)?.[1];
    if (shared) return NOT_TOML.test(shared) ? [] : [[shared, 'as the workspace says']];
    if (!name || NOT_TOML.test(name)) return [];
    if (value !== undefined) return plain.test(value) ? [[name, value]] : [];
    const said = table(inside);
    return said ? [[name, said]] : [];
  };

  const PIP = /^\s*([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*(?:@\s*(\S+)|([=<>!~][^;#\\]*))?\s*(?:[;#\\]|--|$)/;
  const python = (path = '', line = '', before = '') => {
    if (path.endsWith('.txt')) {
      const git = /^\s*(?:-e\s+)?(git\+[^\s#]+)(?:#egg=([\w.-]+))?/.exec(line);
      if (git) return [[git[2] ?? place(git[1], true), from(git[1])]];
      const [, name, address, version = ''] = PIP.exec(line) ?? [];
      return name ? [[name, address ? from(address) : version.trim()]] : [];
    }
    const quoted = [...line.matchAll(/"([A-Za-z0-9][\w.-]*)(?:\[[^\]"]*\])?\s*(?:@\s*([^";\s]+)|([=<>!~][^";]*))/g)];
    if (quoted.length)
      return quoted.map(([, name = '', address, version = '']) => [name, address ? from(address) : version.trim()]);
    // Many settings of tools look like a version too, so a plain number counts only with all of its three parts.
    return toml(line, before, /^([~^<>=!*]|\d+\.\d+\.\d+)/);
  };

  const gradle = (path = '', line = '') => {
    if (/^\s*(\/\/|\*|#)/.test(line)) return [];
    if (path.endsWith('.properties')) {
      const version = /^distributionUrl=.*gradle-(\d[\w.-]*?)-(?:bin|all)\.zip/.exec(line)?.[1];
      return version ? [['Gradle itself', version]] : [];
    }
    const whole = [...line.matchAll(/"([\w.-]+:[\w.-]+):([^":@]*(?:\d|\$)[^":@]*|latest[^":@]*)[^"]*"/g)];
    if (whole.length) return whole.map(([, name = '', version = '']) => [name, version]);
    const [, how, id, version] = /\b(id|kotlin)\s*\(?\s*"([\w.-]+)"\s*\)?\s*version\s*\(?\s*"([^"]+)"/.exec(line) ?? [];
    if (id && version) return [[how === 'id' ? id : `kotlin-${id}`, version]];
    if (path.endsWith('.toml')) {
      const [, key, value, inside = ''] = /^\s*([\w.-]+)\s*=\s*(?:"([^"]*\d[^"]*)"|\{(.*)\})/.exec(line) ?? [];
      if (key && value) return [[key, value]];
      const group = /\bgroup\s*=\s*"([^"]+)"/.exec(inside)?.[1];
      const name = /\b(?:module|id|name)\s*=\s*"([^"]+)"/.exec(inside)?.[1];
      const ref = /\bversion\.ref\s*=\s*"([^"]+)"/.exec(inside)?.[1];
      return name ? [[group ? `${group}:${name}` : name, ref ? `as “${ref}” says` : (table(inside) ?? '')]] : [];
    }
    const bare =
      /\b(?:api|classpath|kapt|ksp|annotationProcessor|\w*[iI]mplementation|\w+Only)\b[\s(]*(?:\w+\()?"([\w.-]+:[\w.-]+)"/;
    const name = bare.exec(line)?.[1];
    return name ? [[name, '']] : [];
  };

  const swift = (line = '', before = '', after = '') => {
    if (/^\s*\/\//.test(line)) return [];
    const [, address, rest = ''] = /\burl:\s*"([^"]+)"(.*)/.exec(line) ?? [];
    const said = address ? (/"/.test(rest) ? rest : after) : line;
    // A version on a line of its own, below an address that did not change.
    if (!address && (!/^\s*(from|exact|branch|revision|\.upTo\w+|"\d)/.test(line) || /\burl:[^"]*"[^"]+",?\s*$/.test(before))) return [];
    const [, how, ref = ''] = /\b(branch|revision)\b[:(\s]*"([^"]+)"/.exec(said) ?? [];
    const range = /"(v?\d[^"]*)"(?:\s*(\.\.[.<])\s*"([^"]+)")?/.exec(said);
    const version = how ? `${how} ${how === 'branch' ? ref : ref.slice(0, 7)}` : range?.slice(1).join('');
    if (!address && !version) return [];
    return [[address ? place(address, true) : 'a package named on another line', version ?? '']];
  };

  const actions = (line = '') => {
    const [, name = '', ref = '', note] =
      /^\s*(?:-\s*)?uses:\s*["']?([^\s"'#@]+)@([^\s"'#]+)["']?\s*(?:#\s*(v?\d[\w.-]*))?/.exec(line) ?? [];
    if (!name || name.startsWith('.') || name.startsWith('docker:')) return [];
    if (/^[0-9a-f]{40}$/.test(ref)) return [[name, `${note ? `${note}, ` : ''}commit ${ref.slice(0, 7)}`]];
    return [[name, /^v?\d/.test(ref) ? ref : `branch or tag ${ref}`]];
  };

  /** For each system its lists of packages, its lock files, and how a line of a list is read: names with versions. */
  const SYSTEMS = [
    {
      system: 'npm',
      list: /(^|\/)(package\.json|pnpm-workspace\.yaml)$/,
      lock: /(^|\/)(bun\.lockb?|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock)$/,
      named: 'package.json',
      read: (path = '', line = '') => {
        const json = /^\s*"([^"]+)"\s*:\s*"([^"]*)"/;
        const yaml = /^\s+["']?([^\s"':]+)["']?:\s+["']?([^"'#]*[^"'#\s])/;
        const [, name, value] = (path.endsWith('.json') ? json : yaml).exec(line) ?? [];
        return npm(name, value);
      },
    },
    {
      system: 'Cargo',
      list: /(^|\/)Cargo\.toml$/,
      lock: /(^|\/)Cargo\.lock$/,
      named: 'Cargo.toml',
      read: (_ = '', line = '', before = '') => toml(line, before, /^\s*([~^=<>]*\s*\d|\*$)/),
    },
    {
      system: 'Go',
      list: /(^|\/)go\.mod$/,
      lock: /(^|\/)go\.sum$/,
      named: 'go.mod',
      read: (_ = '', line = '') => {
        const [, name, version = ''] = /^\s*(?:require\s+)?([^\s()]+\.[^\s()]+)\s+(v\d\S*)/.exec(line) ?? [];
        if (!name || line.includes('=>')) return [];
        return [[name, version + (line.includes('// indirect') ? ', indirect' : '')]];
      },
    },
    {
      system: 'Python',
      list: /(^|\/)(pyproject\.toml|Pipfile|[^/]*requirements[^/]*\.txt|requirements\/[^/]+\.txt|constraints\.txt)$/,
      lock: /(^|\/)(poetry\.lock|uv\.lock|pdm\.lock|Pipfile\.lock)$/,
      named: 'pyproject.toml or Pipfile',
      read: (path = '', line = '', before = '') => python(path, line.replaceAll("'", '"'), before),
    },
    {
      system: 'Gradle',
      list: /(^|\/)([^/]*\.gradle(\.kts)?|[^/]*\.versions\.toml|gradle-wrapper\.properties)$/,
      lock: /(^|\/)gradle\.lockfile$/,
      named: 'Gradle file',
      read: (path = '', line = '') => gradle(path, line.replaceAll("'", '"')),
    },
    {
      system: 'Swift',
      list: /(^|\/)(Package(@swift-[\d.]+)?\.swift)$/,
      lock: /(^|\/)Package\.resolved$/,
      named: 'Package.swift',
      read: (_ = '', line = '', before = '', after = '') => swift(line, before, after),
    },
    {
      system: 'GitHub Actions',
      list: /(^|\/)(\.github\/workflows\/[^/]+|action)\.ya?ml$/,
      lock: /^$/,
      named: '',
      read: (_ = '', line = '') => actions(line),
    },
  ];
  // These have no lock file as a rule, so it is nothing odd when none changes.
  const NO_LOCK = /\.txt$|gradle|\.versions\.toml$|\.ya?ml$/;

  /** Lines that say where packages come from. Each has the address in brackets. */
  const SOURCES = [
    { files: /(^|\/)(package-lock|npm-shrinkwrap)\.json$/, line: /"resolved":\s*"([a-z+]+:\/\/[^"]+)"/ },
    { files: /(^|\/)yarn\.lock$/, line: /^\s*(?:resolved "|resolution: "[^"]*@)([a-z+]+:\/\/[^"]+)/ },
    { files: /(^|\/)pnpm-lock\.yaml$/, line: /\b(?:tarball|repo): ([a-z+]+:[^\s,}]+)/ },
    { files: /(^|\/)bun\.lock$/, line: /"(?:[^"]*@)??((?:git\+|github:|https?:\/\/)[^"]+)"/ },
    { files: /(^|\/)Cargo\.lock$/, line: /^source = "(?:registry\+|sparse\+)?([^"]+)"/ },
    {
      files: /(^|\/)(poetry|uv|pdm|Pipfile)\.lock$/,
      line: /\b(?:registry|git|url)"?\s*[=:]\s*"([a-z+]+:\/\/[^"]+)"/,
    },
    {
      files: /(^|\/)(\.npmrc|\.yarnrc(\.yml)?|bunfig\.toml)$/,
      line: /^[^#;]*registry\w*["']?\s*[=:\s]\s*["']?(https?:\/\/[^\s"']+)/i,
    },
    { files: /\.txt$|(^|\/)pip\.conf$/, line: /^\s*(?:-i|(?:--)?(?:extra-)?index-url)[\s=]+(https?:\S+)/ },
    { files: /(^|\/)(pyproject\.toml|Pipfile)$/, line: /^\s*url\s*=\s*["'](https?:[^"']+)/ },
    {
      files: /\.gradle(\.kts)?$/,
      line: /^\s*(?:maven\b[^"']*|url\s+|url\s*=?\s*uri\(\s*)["'](https?:\/\/[^"']+)/,
    },
    { files: /(^|\/)gradle-wrapper\.properties$/, line: /^distributionUrl=(\S+)/ },
  ];

  const ON_INSTALL = /^\s*"(preinstall|install|postinstall|prepare)"\s*:\s*"((?:[^"\\]|\\.)*)"/;
  const HAS_SCRIPT = /^\s*("hasInstallScript"|requiresBuild): true/;
  const LOOSE = /^(\*|x|latest|next|canary|beta|branch .*|)$/;

  /** The three numbers of the first version in it, or none. */
  const numbers = (version = '') => {
    const found = /^[\s^~<>=!v]*(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(version);
    return found ? found.slice(1).map((n) => Number(n ?? 0)) : [];
  };
  /** How far one version is from the other. Before 1.0, the next number is the one that may break something. */
  const step = (was = '', now = '') => {
    const [a, b] = [numbers(was), numbers(now)];
    const at = a.length && b.length ? a.findIndex((n, i) => n !== b[i]) : -1;
    if (at < 0) return 'Changed';
    if ((a[at] ?? 0) > (b[at] ?? 0)) return 'Lowered';
    return a.slice(0, at).every((n) => n === 0) ? 'Big step' : 'Raised';
  };
  const ORDER = ['Big step', 'Lowered', 'Added', 'Changed', 'Other settings', 'Removed', 'Raised'];
  const label = (name = '', version = '') => (version ? `${name} ${version}` : `${name}, without a version`);
  /** In Go the major version is a part of the name. */
  const keyOf = (name = '') => name.replace(/[/.]v\d+$/, '');

  const alike = (a = { name: '', version: '' }, b = a) => a.name === b.name && a.version === b.version;

  return {
    fills: ['list', 'panel'],
    run: (pr) => {
      const files = pr.files
        .filter((f) => !COPIED.test(f.path))
        // One that only has another name now has no lines either, and says nothing about packages.
        .filter((f) => f.added.length || f.removed.length || f.linesMissing || f.path.endsWith('.lockb'));
      const allNamed = pr.files.length < MOST_FILES;

      const notes = new Map([['', { word: '', path: '', line: 0 }]]);
      notes.clear();
      const note = (word = '', text = '', path = '', line = 0) => {
        if (!notes.has(text)) notes.set(text, { word, path, line });
      };
      const changes = [{ how: '', text: '', system: '', path: '' }];
      changes.pop();

      const reads = SYSTEMS.map((s) => ({
        ...s,
        lists: files.filter((f) => s.list.test(f.path)),
        locks: files.filter((f) => s.lock.test(f.path)),
      })).filter((s) => s.lists.length || s.locks.length);

      for (const { system, lists, read } of reads)
        for (const { path, added, addedAt, removed } of lists) {
          const found = (lines = [''], at = [0]) => {
            const beside = (i = 0, d = 1) => (!at.length || at[i + d] === (at[i] ?? 0) + d ? lines[i + d] : '');
            return lines.flatMap((line, i) =>
              line.length > LONGEST
                ? []
                : read(path, line, beside(i, -1), beside(i, 1)).map(([name = '', version = '']) => ({
                  name,
                  version,
                  line: at[i] ?? 0,
                  text: line.trim().replace(/,$/, ''),
                })),
            );
          };
          const [now, was] = [found(added, addedAt), found(removed, [])];
          const say = (how = '', text = '') => changes.push({ how, text, system, path });
          const [byKey, wasByKey] = [now, was].map((all) => Map.groupBy(all, (p) => keyOf(p.name)));
          for (const key of new Set([...now, ...was].map((p) => keyOf(p.name)))) {
            const [here, there] = [byKey?.get(key) ?? [], wasByKey?.get(key) ?? []];
            const fresh = here.filter((p, i) => !there.some((o) => alike(o, p)) && here.findIndex((o) => alike(o, p)) === i);
            const gone = there.filter((p, i) => !here.some((o) => alike(o, p)) && there.findIndex((o) => alike(o, p)) === i);
            for (const [i, p] of fresh.entries()) {
              const old = gone[i];
              const how = old ? step(old.version, p.version) : 'Added';
              if (!old) say(how, label(p.name, p.version));
              else if (how === 'Changed') say(how, `${label(old.name, old.version)}, now ${p.version || 'without one'}`);
              else say(how, `${old.name} ${old.version} to ${p.version}`);
              if (p.version.startsWith('from ') && p.version !== 'from a folder here')
                note('other source', `${p.name} comes ${p.version}, not from the usual registry.`, path, p.line);
              else if (LOOSE.test(p.version) && system !== 'Gradle')
                note('no fixed version', `${p.name} has no fixed version${p.version && `: ${p.version}`}.`, path, p.line);
            }
            for (const p of gone.slice(fresh.length)) say('Removed', label(p.name, p.version));
            if (system !== 'Cargo' && system !== 'Python') continue;
            for (const p of here) {
              const same = there.filter((o) => alike(o, p));
              if (same.length && !same.some((o) => o.text === p.text)) say('Other settings', label(p.name, p.version));
            }
          }
        }

      for (const { path, added, addedAt, removed } of files) {
        const base = path.replace(/^.*\//, '');
        if (base === 'package.json')
          for (const [i, line] of added.entries()) {
            const [, name, command = ''] = ON_INSTALL.exec(line) ?? [];
            const same = removed.some((r) => ON_INSTALL.exec(r)?.[0].trim() === ON_INSTALL.exec(line)?.[0].trim());
            const short = command.length > 120 ? `${command.slice(0, 120)}…` : command;
            if (name && !same) note('install script', `“${name}” runs on install: ${short}`, path, addedAt[i]);
          }
        if (/^(package-lock|npm-shrinkwrap)\.json$|^pnpm-lock\.yaml$/.test(base))
          for (const [i, line] of added.entries()) {
            if (!HAS_SCRIPT.test(line)) continue;
            // Its name stands above it, on the first line that is further to the left. It may not be a part of the diff.
            const deep = line.search(/\S/);
            const up = added.slice(0, i).findLastIndex((l) => l.search(/\S/) < deep);
            const head = up >= 0 && (addedAt[i] ?? 0) - (addedAt[up] ?? 0) === i - up ? (added[up] ?? '') : '';
            if (head && removed.includes(head)) continue;
            const name = head.replace(/^.*node_modules\//, '').replace(/^[\s"'/]+|["']?:\s*\{?\s*$/g, '');
            note('install script', `${name || 'A package'} has a script that runs on install, says ${base}.`, path, addedAt[i]);
          }
        if (base === 'go.mod')
          for (const [i, line] of added.entries()) {
            const [, name, by, version = ''] =
              /^\s*(?:replace\s+)?([^\s/]\S*)(?:\s+v\S+)?\s+=>\s+(\S+)(?:\s+(v\S+))?/.exec(line) ?? [];
            if (name) note('other source', `${name} is replaced by ${`${by} ${version}`.trim()}.`, path, addedAt[i]);
          }
        for (const { files: kind, line: address } of SOURCES) {
          if (!kind.test(path)) continue;
          const placeIn = (line = '') => (line.length > LONGEST ? '' : place(address.exec(line)?.[1]));
          const before = new Set(removed.map((l) => placeIn(l)));
          for (const [i, line] of added.entries()) {
            const at = placeIn(line);
            if (at && !USUAL.test(at) && !before.has(at))
              note('other source', `${base} takes packages from ${at}, which is not the usual registry.`, path, addedAt[i]);
          }
        }
      }

      const locks = allNamed
        ? reads.flatMap(({ system, lists, locks: locked, named }) => {
          const changed = changes.find((c) => c.system === system && !NO_LOCK.test(c.path));
          const [lock] = locked;
          if (!lock) return changed ? [`${changed.path} changes packages, but no lock file changes with it.`] : [];
          const xcode = system === 'Swift' && files.find((f) => f.path.endsWith('.pbxproj'));
          if (xcode) return [`${lock.path} changes. Xcode keeps the list for it in ${xcode.path}, which is not read here.`];
          if (!lists.length) return [`${lock.path} changes, but no ${named} does.`];
          const seen = !lists.some((f) => f.linesMissing) && !changes.some((c) => c.system === system);
          return seen ? [`${lock.path} changes, but no package was seen to change in ${lists[0]?.path}.`] : [];
        })
        : [];

      const about = files.filter(
        (f) =>
          SYSTEMS.some((s) => s.list.test(f.path) || s.lock.test(f.path)) || SOURCES.some((s) => s.files.test(f.path)),
      );
      const unread = [
        ...about.filter((f) => f.linesMissing).map((f) => `${f.path} was too large to read.`),
        ...about
          .filter((f) => !f.linesMissing && f.path.endsWith('.lockb'))
          .map((f) => `${f.path} is not text, so it was not read.`),
      ];

      // The same change in many files is one line.
      const several = new Set(changes.map((c) => c.system)).size > 1;
      const rows = new Map([['', { how: '', paths: new Set(['']) }]]);
      rows.clear();
      for (const { how, text, system, path } of changes) {
        const row = `${how}: ${text}${several ? ` (${system})` : ''}`;
        rows.set(row, { how, paths: new Set([...(rows.get(row)?.paths ?? []), path]) });
      }
      const list = [...rows]
        .toSorted(([, a], [, b]) => ORDER.indexOf(a.how) - ORDER.indexOf(b.how))
        .map(([row, { paths }]) => (paths.size > 1 ? `${row}, in ${paths.size} files` : row));

      if (!list.length && !notes.size && !locks.length && !unread.length) return { list: [], panel: [] };

      const worst = ['install script', 'other source', 'no fixed version'];
      const all = [...notes].toSorted(([, a], [, b]) => worst.indexOf(a.word) - worst.indexOf(b.word));
      const hows = changes.map((c) => c.how);
      const word =
        all[0]?.[1].word ??
        (hows.includes('Big step') ? 'big step' : hows.includes('Added') ? 'new package' : undefined) ??
        (locks.length ? 'lock file' : undefined);
      const panel = [
        ...all.slice(0, MOST_NOTES).map(([text, { path, line }]) => ({ text, at: { path, line } })),
        ...(all.length > MOST_NOTES ? [{ text: `And ${all.length - MOST_NOTES} more like these.` }] : []),
        ...(list.length ? [{ list }] : []),
        ...(locks.length ? [{ list: locks }] : []),
        ...(unread.length ? [{ list: unread }] : []),
        ...(allNamed ? [] : [{ text: `GitHub names only ${MOST_FILES} files, so there may be more.` }]),
      ];
      return { list: word ? ['packages', word] : ['packages'], panel };
    },
  };
})();
