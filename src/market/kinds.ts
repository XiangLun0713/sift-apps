import { fromCode as toLayout } from '../panels/code';
import { fromCode as toPet } from '../pet/code';
import { fromCode as toSpace } from '../spaces/code';
import { fromCodes as toThemes } from '../themes/code';
import { isMoving, readTheme } from '../worlds/theme';

type About = {
  /** What the filter and one of them are called. */
  name: string;
  one: string;
  /** What an older Sift calls one when it sends one in. */
  was?: string[];
  /** The file that holds the thing itself. */
  file: string;
  longestName: number;
  /** What it is called inside, or null when it cannot be read. */
  named?(text: string): string | null;
  /** Another file that can stand in its place. It is written by hand, and comes as a pull request and not from Sift. */
  hand?: {
    file: string;
    one: string;
    is(text: string): boolean;
    named(text: string): string | null;
    /** What is wrong with it, in words for its maker. */
    wrong(text: string): string[];
    /** The SHA-256 of the picture it needs beside it. */
    picture(text: string): string | null;
  };
};
/** What the marketplace can hold, by the name of its folder. A new kind is one more line here, and one in `Look.tsx`. */
export const KINDS = {
  plugins: { name: 'Plugins', one: 'plugin', file: 'plugin.ts', longestName: 40 },
  layouts: {
    name: 'Layouts',
    one: 'layout',
    file: 'code.txt',
    longestName: 40,
    named: (code) => toLayout(code)?.name ?? null,
  },
  themes: {
    name: 'Themes',
    one: 'theme',
    was: ['look'],
    file: 'code.txt',
    longestName: 40,
    named: (code) => toThemes(code)?.[0]!.name ?? null,
    hand: {
      file: 'theme.json',
      one: 'theme that can move',
      is: isMoving,
      named: (text) => readTheme(text).theme?.name ?? null,
      wrong: (text) => readTheme(text).faults,
      picture: (text) => readTheme(text).theme?.picture ?? null,
    },
  },
  pets: { name: 'Pets', one: 'pet', file: 'code.txt', longestName: 16, named: (code) => toPet(code)?.name ?? null },
  workspaces: {
    name: 'Workspaces',
    one: 'workspace',
    file: 'code.txt',
    longestName: 40,
    named: (code) => toSpace(code)?.name ?? null,
  },
} satisfies Record<string, About>;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as Kind[];
export const isKind = (id: string): id is Kind => Object.hasOwn(KINDS, id);
export const aboutKind = (kind: Kind): About => KINDS[kind];
export const isByHand = (kind: Kind, text: string) => aboutKind(kind).hand?.is(text) ?? false;
/** What this one is called, such as a theme that can move. */
export const oneOf = ({ kind, text }: { kind: Kind; text: string }) =>
  isByHand(kind, text) ? aboutKind(kind).hand!.one : aboutKind(kind).one;
