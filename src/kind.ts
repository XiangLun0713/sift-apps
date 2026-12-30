export type Kind = 'code' | 'test' | 'doc' | 'generated';

const TEST = /(^|\/)(__tests?__|__mocks__|e2e)\/|\.(spec|test)\.[cm]?[jt]sx?$/;
export const DOC = /\.mdx?$|(^|\/)(docs|openwiki)\//;
export const LOCK = /(^|\/)(bun\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|Podfile\.lock)$/;
const GENERATED = /\.(snap|svg)$|(^|\/)generated\//;

/** What a file is, by its path alone. */
export const kindOf = (path: string): Kind =>
  LOCK.test(path) || GENERATED.test(path) ? 'generated' : TEST.test(path) ? 'test' : DOC.test(path) ? 'doc' : 'code';
