/**
 * Reads what someone sent in to the marketplace as an issue. It says in one comment what is wrong, or that it is ready.
 * Once a maintainer sets the label, it opens a pull request. All of it is text by strangers: it is looked at and never run.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromIssue, type Issue, START } from '../src/market/issue';
import { type Raw, readItem } from '../src/market/item';
import { aboutKind, isKind } from '../src/market/kinds';
import { makeChecker } from '../src/typed/checker';
import { files } from '../src/typed/files';

export const LABEL = 'accepted';
/** In front of the comment, so that the script finds its own. */
const MARK = '<!-- sift marketplace -->';
const BOT = 'github-actions[bot]';
const SETTING = 'Settings, Actions, General, “Allow GitHub Actions to create and approve pull requests”';

/** What GitHub tells a workflow. Everything about the issue is as it was in that moment. */
export type Told = {
  action: string;
  issue: { number: number; title: string; body: string | null; user: { login: string } };
  label?: { name: string };
  sender: { login: string };
};
export type Said = { id: number; by: string; text: string };
export type Change = { branch: string; title: string; body: string; folder: string; files: Record<string, string> };
/** All that the script can do on GitHub. */
export type Hub = {
  comments(issue: number): Promise<Said[]>;
  /** In place of the comment with this id, when there is one. */
  comment(issue: number, text: string, id?: number): Promise<void>;
  takeLabelOff(issue: number): Promise<void>;
  /** What GitHub calls it: `admin`, `write`, `read` or `none`. */
  access(login: string): Promise<string>;
  /** The address of the pull request, or null when this repository does not let Actions open one. */
  propose(change: Change): Promise<string | null>;
};
/** The files of an item that is in the folder already. */
export type Shelf = (kind: string, folder: string) => Record<string, string> | null;

const hashOf = ({ title, body }: Issue, by: string) =>
  new Bun.CryptoHasher('sha256').update(JSON.stringify([title, body, by])).digest('hex');
const textOf = ({ issue }: Told): Issue => ({ title: issue.title, body: issue.body ?? '' });

export type Read = { raw: Raw | null; faults: string[]; hash: string };
/** Form, size, names, icon, strict types, and whose it is. The same text always gives the same answer. */
export function look(told: Told, shelf: Shelf): Read {
  const by = told.issue.user.login;
  const issue = textOf(told);
  const hash = hashOf(issue, by);
  const { raw, faults } = fromIssue(issue, by);
  if (!raw) return { raw, faults, hash };
  const { item, faults: more } = readItem(raw);
  if (!item) return { raw: null, faults: more, hash };
  const wrong: string[] = [];
  const there = shelf(item.kind, item.folder);
  if (there && ownerOf(there)?.toLowerCase() !== by.toLowerCase())
    wrong.push(`There is a ${aboutKind(item.kind).one} with this name by someone else. Choose another name`);
  if (item.kind === 'plugins') {
    const checker = makeChecker(files());
    for (const { from, text } of checker.check(item.text).faults)
      wrong.push(`plugin.ts, line ${item.text.slice(0, from).split('\n').length}: ${text}`);
    // Sift keeps the formatted text, and what a maintainer reads must be exactly what others get.
    const kept = checker.format(item.text, 0, 0).source.split('\n');
    const other = item.text.split('\n').findIndex((l, i, all) => l !== kept[i] || all.length !== kept.length);
    if (!wrong.length && item.text !== kept.join('\n'))
      wrong.push(
        `plugin.ts, line ${other + 1}: this is not as Sift formats it. Save it in Sift, and take the text from there`,
      );
  }
  return { raw: wrong.length ? null : raw, faults: wrong, hash };
}
function ownerOf(texts: Record<string, string>): string | null {
  try {
    const { owner } = JSON.parse(texts['item.json'] ?? '') as { owner?: unknown };
    return typeof owner === 'string' ? owner : null;
  } catch {
    return null;
  }
}

/** Words of a stranger stand in a block of their own, so they name nobody and look like nothing else. */
function block(lines: string[]) {
  const text = lines.map((l) => l.replaceAll('`', "'").replaceAll(/\s+/g, ' ').slice(0, 300));
  return `\`\`\`text\n${text.slice(0, 30).join('\n')}\n\`\`\``;
}
const hashLine = (hash: string) => `Text: \`${hash}\``;
/** The one comment. `more` is what came of the label. */
export const toComment = ({ faults, hash }: Read, more = '') =>
  [
    MARK,
    faults.length
      ? `This is not ready yet. Change the text of the issue, and it is checked again.\n\n${block(faults)}`
      : `This is ready. A maintainer reads all of it, and sets the label \`${LABEL}\` to take it in.`,
    more,
    hashLine(hash),
  ]
    .filter(Boolean)
    .join('\n\n');

/** A folder that is written whole: a file that is no longer in the item goes. */
function changeOf(told: Told, raw: Raw): Change {
  const { number, user } = told.issue;
  const { name } = JSON.parse(raw.files['item.json']!) as { name: string };
  const { one } = aboutKind(raw.kind as never);
  const { body } = textOf(told);
  return {
    branch: `market/issue-${number}`,
    title: `feat: the ${one} ${name} is in the marketplace`,
    body: [
      `From #${number}, sent in by ${user.login}. Merging this is the real yes: from then on everyone can add it.`,
      `The checks wait until someone presses “Approve workflows to run”.`,
      `Closes #${number}`,
      '---',
      body.replaceAll('\r\n', '\n').trimEnd(),
    ].join('\n\n'),
    folder: `marketplace/${raw.kind}/${raw.folder}`,
    files: raw.files,
  };
}

export async function answer(told: Told, hub: Hub, shelf: Shelf) {
  const { number, title } = told.issue;
  const own = (await hub.comments(number)).findLast((c) => c.by === BOT && c.text.startsWith(MARK));
  if (!title.startsWith(START) && !own) return;
  const isLabel = told.action === 'labeled';
  if (isLabel && told.label?.name !== LABEL) return;
  const read = look(told, shelf);
  const say = (more?: string) => hub.comment(number, toComment(read, more), own?.id);
  if (!isLabel) {
    // Whoever accepted it had read another text.
    await hub.takeLabelOff(number);
    return say();
  }
  const refuse = async (why: string) => {
    await hub.takeLabelOff(number);
    await say(why);
  };
  if (!['admin', 'write'].includes(await hub.access(told.sender.login)))
    return refuse(`Only someone who can write to this repository sets the label \`${LABEL}\`.`);
  if (!own?.text.endsWith(hashLine(read.hash)))
    return refuse(
      'The text is not the one that was checked last, so nothing was taken in. Read it again, and set the label again.',
    );
  if (!read.raw) return refuse('Nothing was taken in.');
  const url = await hub.propose(changeOf(told, read.raw));
  if (url) return say(`Taken in with ${url}`);
  return refuse(
    `This repository does not let Actions open pull requests. Its owner turns it on in ${SETTING}. Then set the label again.`,
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each question has an answer of another shape
type Answer = any;
/** GitHub over the network, with the token of the workflow. */
function github(repo: string, token: string, api: string): Hub {
  const ask = async (method: string, path: string, body?: unknown): Promise<{ status: number; said: Answer }> => {
    const answered = await fetch(`${api}/repos/${repo}/${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await answered.text();
    return { status: answered.status, said: text ? JSON.parse(text) : null };
  };
  const must = async (method: string, path: string, body?: unknown) => {
    const { status, said } = await ask(method, path, body);
    if (status >= 300) throw new Error(`${method} ${path}: ${status} ${said?.message ?? ''}`);
    return said;
  };
  return {
    comments: async (issue) => {
      const all: Said[] = [];
      for (let page = 1; ; page++) {
        const some = await must('GET', `issues/${issue}/comments?per_page=100&page=${page}`);
        for (const c of some) all.push({ id: c.id, by: c.user?.login ?? '', text: c.body ?? '' });
        if (some.length < 100) return all;
      }
    },
    comment: async (issue, body, id) => {
      await (id
        ? must('PATCH', `issues/comments/${id}`, { body })
        : must('POST', `issues/${issue}/comments`, { body }));
    },
    takeLabelOff: async (issue) => {
      const { status } = await ask('DELETE', `issues/${issue}/labels/${LABEL}`);
      // Mostly it is not there.
      if (status >= 300 && status !== 404) throw new Error(`The label could not be taken off: ${status}`);
    },
    access: async (login) => {
      const { status, said } = await ask('GET', `collaborators/${encodeURIComponent(login)}/permission`);
      return status === 200 ? said.permission : 'none';
    },
    propose: async ({ branch, title, body, folder, files: texts }) => {
      const main = (await must('GET', 'git/ref/heads/main')).object.sha;
      const base = await must('GET', `git/commits/${main}`);
      const old = await ask('GET', `contents/${folder}?ref=${main}`);
      const gone = (old.status === 200 ? (old.said as { name: string }[]) : []).filter((f) => !(f.name in texts));
      const file = { mode: '100644', type: 'blob' };
      const tree = await must('POST', 'git/trees', {
        base_tree: base.tree.sha,
        tree: [
          ...Object.entries(texts).map(([name, content]) => ({ ...file, path: `${folder}/${name}`, content })),
          ...gone.map(({ name }) => ({ ...file, path: `${folder}/${name}`, sha: null })),
        ],
      });
      const { sha } = await must('POST', 'git/commits', { message: title, tree: tree.sha, parents: [main] });
      const made = await ask('POST', 'git/refs', { ref: `refs/heads/${branch}`, sha });
      // It was accepted before. The branch is only ever written by this script.
      if (made.status === 422) await must('PATCH', `git/refs/heads/${branch}`, { sha, force: true });
      else if (made.status >= 300) throw new Error(`The branch could not be made: ${made.status}`);
      const [open] = await must('GET', `pulls?state=open&head=${repo.split('/')[0]}:${branch}`);
      if (open) return (await must('PATCH', `pulls/${open.number}`, { title, body })).html_url;
      const { status, said } = await ask('POST', 'pulls', { title, body, head: branch, base: 'main' });
      if (status === 403 && /not permitted to create/i.test(said?.message)) return null;
      if (status >= 300) throw new Error(`The pull request could not be opened: ${status} ${said?.message}`);
      return said.html_url;
    },
  };
}

/** What lies in the folder now, in the checkout of `main`. */
const shelfIn =
  (root: string): Shelf =>
  (kind, folder) => {
    const at = join(root, kind, folder);
    if (!isKind(kind) || !existsSync(at)) return null;
    return Object.fromEntries(readdirSync(at).map((f) => [f, readFileSync(join(at, f), 'utf8')]));
  };

if (import.meta.main) {
  const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GITHUB_API_URL, GH_TOKEN } = process.env;
  if (!GITHUB_EVENT_PATH || !GITHUB_REPOSITORY || !GITHUB_API_URL || !GH_TOKEN)
    throw new Error('This runs in a workflow. To look at an item, run `bun test src/market`');
  const told = (await Bun.file(GITHUB_EVENT_PATH).json()) as Told;
  const hub = github(GITHUB_REPOSITORY, GH_TOKEN, GITHUB_API_URL);
  await answer(told, hub, shelfIn(join(import.meta.dir, '../marketplace')));
}
