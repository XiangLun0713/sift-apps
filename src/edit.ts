import type { EditNow, Label, Reviewer } from './api';

export type Wanted = { title: string; body: string; labels: Label[]; asked: Reviewer[] };
const missing = <T>(from: T[], list: T[], id: (x: T) => string) =>
  from.filter((x) => !list.some((y) => id(y) === id(x)));
const id = (r: Reviewer) => `${r.team} ${r.name}`;
const names = (all: Reviewer[], team: boolean) => all.filter((r) => r.team === team).map((r) => r.name);

/** Only what differs, each text with what it was. A text box gives plain line endings, which is no change by itself. */
export function changes(now: EditNow, want: Wanted) {
  const plain = (s: string) => s.replace(/\r\n/g, '\n');
  const text = (was: string, is: string): [string, string] | null => (plain(was) === plain(is) ? null : [was, is]);
  const [add, drop] = [missing(want.asked, now.asked, id), missing(now.asked, want.asked, id)];
  const name = (l: Label) => l.name;
  return {
    title: text(now.title, want.title),
    body: text(now.body, want.body),
    add_labels: missing(want.labels, now.labels, name).map(name),
    drop_labels: missing(now.labels, want.labels, name).map(name),
    add_people: names(add, false),
    add_teams: names(add, true),
    drop_people: names(drop, false),
    drop_teams: names(drop, true),
  };
}
export const isEmpty = (e: ReturnType<typeof changes>) => Object.values(e).every((v) => v === null || v.length === 0);
