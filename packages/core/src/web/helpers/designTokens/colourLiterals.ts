/**
 * The check on new UI colour literals (design-tokens-and-dark-mode PRD, rollout step 1). A hex colour in UI
 * source needs an explicit allowance: a category rule (tokens, brand art) or a per-file count (document,
 * legacy). Everything else should use a role from the token manifest. The repository scan and the allowance
 * file live in colourLiterals.spec.ts and colourLiteralAllowances.json.
 */

export type AllowanceCategory = 'brand-art' | 'document' | 'legacy' | 'tokens';

export interface CategoryRule {
  category: Exclude<AllowanceCategory, 'legacy'>;
  /** repository-relative path prefix */
  prefix: string;
  reason: string;
  /** limited to files with one of these endings */
  suffixes?: string[];
  /** any number of literals: the source of truth or supplied artwork, not UI chrome */
  unlimited?: boolean;
}

export interface Allowances {
  /** first matching rule gives a file its category; a file matched by none is legacy */
  categories: CategoryRule[];
  /** most literals allowed per file, for every file not in an unlimited category */
  files: Record<string, number>;
}

/** The scopes of the PRD §2 inventory: UI source of core and both apps */
export const SCAN_SCOPES: Array<{ prefix: string; suffixes: string[] }> = [
  { prefix: 'packages/core/src/web/', suffixes: ['.scss', '.sass', '.css', '.ts', '.tsx', '.svg'] },
  { prefix: 'apps/web/src/', suffixes: ['.scss', '.css', '.ts', '.tsx', '.html'] },
  { prefix: 'apps/app/src/', suffixes: ['.ts', '.tsx'] },
  { prefix: 'apps/app/public/sass/', suffixes: ['.scss'] },
  { prefix: 'apps/app/public/index.html', suffixes: ['.html'] },
];

const EXCLUDED = [
  /\.(spec|test)\.[cm]?[jt]sx?$/,
  /\/__(mocks|snapshots|fixtures)__\//,
  // strings, where "#840" is an error code
  /^packages\/core\/src\/web\/app\/lang\//,
  /^apps\/web\/src\/vendor\//,
];

export const isScanned = (path: string): boolean =>
  SCAN_SCOPES.some(({ prefix, suffixes }) => path.startsWith(prefix) && suffixes.some((s) => path.endsWith(s))) &&
  !EXCLUDED.some((pattern) => pattern.test(path));

/**
 * The PRD §2 hex pattern. A "#" right after a word character, "/" or "&" is a URL fragment or an HTML entity,
 * not a colour.
 */
const HEX_COLOUR = /(?<![\w/&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b/gi;

export const findHexColours = (text: string): string[] => text.match(HEX_COLOUR) ?? [];

export const getRule = (path: string, rules: CategoryRule[]): CategoryRule | undefined =>
  rules.find(
    ({ prefix, suffixes }) => path.startsWith(prefix) && (!suffixes || suffixes.some((s) => path.endsWith(s))),
  );

export const getCategory = (path: string, rules: CategoryRule[]): AllowanceCategory =>
  getRule(path, rules)?.category ?? 'legacy';

export interface Finding {
  allowed: number;
  count: number;
  path: string;
}

export interface LiteralReport {
  /** more literals than allowed: a new UI colour, use a role or add an explicit allowance */
  over: Finding[];
  /** fewer than allowed: run the update to tighten the allowance */
  under: Finding[];
}

/** @param counts literals per scanned file that has any */
export const compareWithAllowances = (counts: Record<string, number>, allowances: Allowances): LiteralReport => {
  const over: Finding[] = [];
  const under: Finding[] = [];

  Object.entries(counts).forEach(([path, count]) => {
    if (getRule(path, allowances.categories)?.unlimited) return;

    const allowed = allowances.files[path] ?? 0;

    if (count > allowed) over.push({ allowed, count, path });
    else if (count < allowed) under.push({ allowed, count, path });
  });
  Object.entries(allowances.files).forEach(([path, allowed]) => {
    if (!(path in counts)) under.push({ allowed, count: 0, path });
  });

  return { over, under };
};

/** The per-file allowances that accept exactly the present literals */
export const recordAllowances = (counts: Record<string, number>, rules: CategoryRule[]): Allowances['files'] =>
  Object.fromEntries(
    Object.entries(counts)
      .filter(([path]) => !getRule(path, rules)?.unlimited)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

export type AllowanceSummary = Record<AllowanceCategory, { files: number; literals: number }>;

export const summarise = (counts: Record<string, number>, rules: CategoryRule[]): AllowanceSummary => {
  const summary: AllowanceSummary = {
    'brand-art': { files: 0, literals: 0 },
    document: { files: 0, literals: 0 },
    legacy: { files: 0, literals: 0 },
    tokens: { files: 0, literals: 0 },
  };

  Object.entries(counts).forEach(([path, count]) => {
    const entry = summary[getCategory(path, rules)];

    entry.files += 1;
    entry.literals += count;
  });

  return summary;
};
