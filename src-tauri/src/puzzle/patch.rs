//! Which fixes are clear enough for a puzzle: one file of code, a few lines in one place, and more than an import.

/// How many lines a fix may replace, how many may take their place, and how far apart they may stand.
const MOST: usize = 6;
const MOST_NEW: usize = 12;
const APART: usize = 16;

const CODE: [&str; 24] = [
    "ts", "tsx", "js", "jsx", "mjs", "cjs", "rs", "go", "java", "kt", "kts", "swift", "py", "rb",
    "php", "cs", "c", "h", "cc", "cpp", "m", "mm", "scala", "dart",
];
/// A change in one of these beside the code explains the fix, or says nothing about it.
const BESIDE: [&str; 6] = ["md", "mdx", "txt", "json", "lock", "snap"];

#[derive(Debug, Default)]
pub struct File {
    path: String,
    /// The lines that are gone, each with its number, and those that came.
    gone: Vec<(usize, String)>,
    came: Vec<String>,
}

/// The numbers of the lines that a fix replaced, and what came for them.
#[derive(Debug, PartialEq)]
pub struct Change {
    pub gone: Vec<usize>,
    pub came: Vec<String>,
}

fn is_commit(line: &str) -> bool {
    line.len() >= 40 && line.bytes().all(|b| b.is_ascii_hexdigit())
}

/// The commits in what `git diff-tree --stdin -p --unified=0` said.
pub fn commits(text: &str) -> Vec<(&str, Vec<File>)> {
    let mut all: Vec<(&str, Vec<File>)> = Vec::new();
    // A line of code can look like a header, so the counts of each part say where it ends.
    let (mut old, mut new, mut at) = (0usize, 0usize, 0usize);
    for line in text.split('\n') {
        let files = all.last_mut().map(|(_, files)| files);
        if let Some(file) = files.and_then(|f| f.last_mut()).filter(|_| old + new > 0) {
            match line.split_at_checked(1) {
                Some(("-", said)) => {
                    file.gone.push((at, said.into()));
                    (old, at) = (old.saturating_sub(1), at + 1);
                }
                Some(("+", said)) => {
                    file.came.push(said.trim_end().into());
                    new = new.saturating_sub(1);
                }
                _ => {}
            }
        } else if is_commit(line) {
            all.push((line, Vec::new()));
        } else if let Some((_, files)) = all.last_mut() {
            if line.starts_with("diff --git ") {
                files.push(File::default());
            } else if let Some(file) = files.last_mut() {
                if let Some(path) = line.strip_prefix("+++ b/") {
                    file.path = path.trim_end_matches('\t').into();
                } else if let Some(counts) = part(line) {
                    (at, old, new) = counts;
                }
            }
        }
    }
    all
}

/// `@@ -12,2 +12 @@`: where the old lines start, how many there are, and how many new ones.
fn part(line: &str) -> Option<(usize, usize, usize)> {
    let mut words = line.strip_prefix("@@ -")?.split(' ');
    let read = |w: &str| -> Option<(usize, usize)> {
        let (at, n) = w.split_once(',').unwrap_or((w, "1"));
        Some((at.parse().ok()?, n.parse().ok()?))
    };
    let (at, old) = read(words.next()?)?;
    let (_, new) = read(words.next()?.strip_prefix('+')?)?;
    Some((at, old, new))
}

fn is_test(path: &str) -> bool {
    let path = path.to_lowercase();
    let name = path.rsplit('/').next().unwrap_or_default();
    let folders = [
        "test",
        "tests",
        "__tests__",
        "e2e",
        "spec",
        "specs",
        "mocks",
        "__mocks__",
        "fixtures",
        "stories",
    ];
    path.split('/').rev().skip(1).any(|f| folders.contains(&f))
        || name
            .split(['.', '_', '-'])
            .any(|w| ["test", "tests", "spec", "stories", "mock"].contains(&w))
        // Such as `CartTest.kt`.
        || name.split('.').next().is_some_and(|n| n.ends_with("test") || n.ends_with("tests"))
}

fn is_made(path: &str) -> bool {
    let path = path.to_lowercase();
    [
        "generated",
        ".gen.",
        ".g.",
        ".pb.",
        ".min.",
        "vendor/",
        "dist/",
        "node_modules/",
    ]
    .iter()
    .any(|p| path.contains(p))
}

/// Whether a line does something. An import or a comment is no fault that anyone could see.
pub fn tells(line: &str) -> bool {
    let line = line.trim();
    let starts = [
        "//", "/*", "*", "#", "import ", "use ", "from ", "package ", "export *", "\"\"\"",
    ];
    line.chars().any(char::is_alphanumeric) && !starts.iter().any(|s| line.starts_with(s))
}

/// The one file whose old lines were wrong. None when a person could not say from those lines alone.
pub fn clear(files: &[File]) -> Option<(&str, Change)> {
    let end = |f: &File| f.path.rsplit('.').next().unwrap_or_default().to_lowercase();
    let mut code = None;
    for f in files {
        if is_test(&f.path) || BESIDE.contains(&&*end(f)) {
            continue;
        }
        if code.is_some() || is_made(&f.path) || !CODE.contains(&&*end(f)) {
            return None;
        }
        code = Some(f);
    }
    let file = code?;
    let (first, last) = (file.gone.first()?.0, file.gone.last()?.0);
    let fits = file.gone.len() <= MOST && file.came.len() <= MOST_NEW && last - first < APART;
    // The lines that say nothing are not where the fault is.
    let gone: Vec<usize> = file
        .gone
        .iter()
        .filter(|(_, l)| tells(l))
        .map(|(n, _)| *n)
        .collect();
    let new_words = file.came.is_empty() || file.came.iter().any(|l| tells(l));
    (fits && new_words && !gone.is_empty()).then(|| {
        let came = file.came.clone();
        (file.path.as_str(), Change { gone, came })
    })
}
