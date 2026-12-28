import { fromCode as toLayout } from '../panels/code';
import { fromCode as toPet } from '../pet/code';
import { fromCode as toSpace } from '../spaces/code';
import { fromCode as toTheme } from '../themes/code';

type About = {
  /** What the filter and one of them are called. */
  name: string;
  one: string;
  /** The file that holds the thing itself. */
  file: string;
  longestName: number;
  /** For one that is a code: the name in it, or null when it cannot be read. */
  named?(code: string): string | null;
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
    name: 'Looks',
    one: 'look',
    file: 'code.txt',
    longestName: 40,
    named: (code) => toTheme(code)?.name ?? null,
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
