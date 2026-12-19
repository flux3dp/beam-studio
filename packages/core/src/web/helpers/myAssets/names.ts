import { sprintf } from 'sprintf-js';

import { MAX_NAME_LENGTH } from './constants';

/** Trimmed and NFC-normalized: the stored form of a personal name */
export const normalizeName = (name: string): string => name.trim().normalize('NFC');

/** Case-insensitive comparison key of a name */
export const getNameKey = (name: string): string => normalizeName(name).toLowerCase();

/** User-perceived characters: an emoji or a letter with its marks counts once */
export const countGraphemes = (text: string): number => {
  const { Segmenter } = Intl as unknown as { Segmenter?: new () => { segment: (input: string) => Iterable<unknown> } };

  if (Segmenter) return Array.from(new Segmenter().segment(text)).length;

  return Array.from(text).length;
};

export const isNameLengthValid = (name: string): boolean => {
  const length = countGraphemes(normalizeName(name));

  return length >= 1 && length <= MAX_NAME_LENGTH;
};

/**
 * Whether a display name contains the filter text: trimmed, normalized, case-insensitive
 * substring matching, in any script. An empty filter matches everything.
 */
export const matchesFilter = (name: string, filter: string): boolean => {
  // Lowercasing a prefix can yield final sigma where the full word
  // has medial sigma. Fold both forms for search only, keeping saved keys.
  const fold = (value: string) => getNameKey(value).replaceAll('ς', 'σ');
  const query = fold(filter);

  return !query || fold(name).includes(query);
};

/** The first free localized default name ("Artwork 3") among the given names */
export const getDefaultName = (template: string, names: string[]): string => {
  const taken = new Set(names.map(getNameKey));
  let index = 1;

  while (taken.has(getNameKey(sprintf(template, index)))) index += 1;

  return sprintf(template, index);
};
