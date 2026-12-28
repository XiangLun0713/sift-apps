import { shortest, type Times } from '../times/times';

/** The same fields as `Hear` in Rust. */
export type Hear = { on: boolean; asked: boolean; mentioned: boolean; failed: boolean };

/** The news that can alert you. */
export const KINDS = {
  asked: 'Asked to review',
  mentioned: 'Mentioned',
  failed: 'Checks failed',
} as const;

/** Whether Sift checks by itself at all. A week with every hour off has no checks, and then nothing is heard either. */
export const checksItself = ({ week }: Times) => shortest(week) > 0;

type Listed = { owners: string[]; repos: string[] | null };
/**
 * What stands in the `List-ID` of GitHub's mails, such as `acme/web <web.acme.github.com>`. The brackets keep a
 * repository apart from one whose name ends the same way. Before you chose repositories, all of your owners' count.
 */
const lists = ({ owners, repos }: Listed) =>
  repos
    ? repos.map((r) => {
        const [owner, name] = r.split('/');
        return `<${name}.${owner}.github.com>`;
      })
    : owners.map((o) => `.${o}.github.com>`);

/** The names are those of the rules in the new Outlook and in Outlook on the web. Empty without a repository. */
export function outlookRule(listed: Listed): string {
  const all = lists(listed);
  if (!all.length) return '';
  return [
    'In Outlook: Settings, Mail, Rules, Add new rule',
    '',
    'Name: GitHub',
    'Condition: Sender address includes',
    '  notifications@github.com',
    'Add another condition: Message header includes',
    ...all.map((l) => `  ${l}`),
    'Action: Move to',
    '  GitHub (a folder you make first)',
    'Save',
  ].join('\n');
}
