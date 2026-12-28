/** What each plugin that comes with Sift does, by its name. A test holds this against the list in `plugins.rs`. */
export const DOES: Record<string, string> = {
  'Missing tests': 'Counts the code files and the test files.',
  'Clock watch': 'Finds new lines that trust the clock of the computer.',
  'Where the lines are': 'Shows how large the change in each file is.',
  'No tests in the list': 'Says “no tests” when code changed without one.',
  'Left behind': 'Marks console.log, debugger and TODO in new lines.',
  'Largest file': 'Says which file has most of the change.',
  'Worth asking': 'Suggests a question when stored data changes.',
  'What the checks run on': 'Lists changed files that the checks depend on.',
  Tagging: 'Puts short tags such as “big” or “no tests” on each PR, and says why.',
};
