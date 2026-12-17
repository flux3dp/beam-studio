/** Characters a downloaded file name cannot contain */
export const PATH_SEPARATORS = ['/', '\\'];

/** Chromium substitutes these characters when suggesting a local download name. */
export const DOWNLOAD_INVALID_CHARACTERS = [...PATH_SEPARATORS, ':', '*', '?', '"', '<', '>', '|'];

/**
 * The name the user typed, without outer whitespace and without a pasted copy of the fixed
 * suffix (matched case-insensitively), so the file ends up with exactly one suffix. Inner dots
 * and any script are kept as they are.
 */
export const normalizeFileStem = (value: string, suffix: string): string => {
  const stem = value.trim();

  if (suffix && stem.toLowerCase().endsWith(suffix.toLowerCase())) {
    return stem.slice(0, -suffix.length).trim();
  }

  return stem;
};

export const hasPathSeparator = (stem: string, separators: string[] = PATH_SEPARATORS): boolean =>
  separators.some((separator) => stem.includes(separator));
