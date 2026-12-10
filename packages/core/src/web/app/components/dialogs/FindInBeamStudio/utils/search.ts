import type { FindResult } from '../types';

/** Case, full/half width and runs of whitespace do not matter. */
export const normalize = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export const getTokens = (query: string): string[] => {
  const normalized = normalize(query);

  return normalized ? normalized.split(' ') : [];
};

const MATCH_TIERS = { alias: 3, exact: 0, label: 2, path: 4, prefix: 1 } as const;

/**
 * How well a row matches, lower is better: the exact name, a name that starts with the query, every
 * word in the name, every word in the name or a reviewed alias, every word somewhere on the row (path,
 * machine). Undefined when a word is found nowhere. CJK text needs no spaces: words are substrings.
 */
export const getMatchTier = (result: FindResult, query: string): number | undefined => {
  const normalizedQuery = normalize(query);
  const tokens = getTokens(query);

  if (tokens.length === 0) return undefined;

  const labels = [result.label, result.enLabel].filter((label): label is string => Boolean(label)).map(normalize);
  const aliases = result.aliases.map(normalize);
  const others = [
    ...result.path,
    ...(result.enPath ?? []),
    result.device?.name ?? '',
    result.deviceIdentity ?? '',
  ].map(normalize);
  const inLabel = (token: string) => labels.some((label) => label.includes(token));
  const inAlias = (token: string) => aliases.some((alias) => alias.includes(token));

  if (labels.includes(normalizedQuery)) return MATCH_TIERS.exact;

  if (labels.some((label) => label.startsWith(normalizedQuery))) return MATCH_TIERS.prefix;

  if (tokens.every(inLabel)) return MATCH_TIERS.label;

  if (aliases.includes(normalizedQuery) || tokens.every((token) => inLabel(token) || inAlias(token))) {
    return MATCH_TIERS.alias;
  }

  if (tokens.every((token) => inLabel(token) || inAlias(token) || others.some((field) => field.includes(token)))) {
    return MATCH_TIERS.path;
  }

  return undefined;
};

const getActionId = (result: FindResult): string | undefined =>
  result.activation.type === 'menu' ? result.activation.id : result.id.split(':')[1];

/**
 * Matching rows, best first: match tier, then usable before unavailable, then the same command on
 * several machines kept together with the selected machine first, then the menu's own order.
 */
export const searchResults = (results: FindResult[], query: string): FindResult[] => {
  const matched = results.flatMap((result) => {
    const tier = getMatchTier(result, query);

    return tier === undefined ? [] : [{ result, tier }];
  });
  // where a command for several machines sits: at its first machine
  const actionRank = new Map<string, number>();

  for (const { result } of matched) {
    if (!result.device) continue;

    const key = getActionId(result) ?? result.id;

    actionRank.set(key, Math.min(actionRank.get(key) ?? Number.POSITIVE_INFINITY, result.order));
  }

  const rankOf = (result: FindResult) =>
    result.device ? (actionRank.get(getActionId(result) ?? result.id) ?? result.order) : result.order;

  return matched
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        Number(a.result.disabled) - Number(b.result.disabled) ||
        rankOf(a.result) - rankOf(b.result) ||
        Number(!a.result.selected) - Number(!b.result.selected) ||
        a.result.order - b.result.order,
    )
    .map(({ result }) => result);
};
