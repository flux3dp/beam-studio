import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import undoManager from '@core/app/svgedit/history/undoManager';

import type { ObjectEntry } from './types';

/** The saved custom name of a piece of artwork (plain text, only when set) */
export const NAME_ATTRIBUTE = 'data-object-name';

/** Longest name, in Unicode code points */
export const NAME_LIMIT = 128;

/**
 * Tags whose name survives save and reopen: each lists `data-object-name` in the sanitizer's per-tag
 * allowlist (`public/js/lib/svgeditor/sanitize.js`). Rename is offered for these only.
 */
export const RENAMEABLE_TAGS = [
  'circle',
  'ellipse',
  'g',
  'image',
  'line',
  'path',
  'polygon',
  'polyline',
  'rect',
  'text',
  'use',
] as const;

const renameable = new Set<string>(RENAMEABLE_TAGS);

export const canRename = (entry: Pick<ObjectEntry, 'element'>): boolean =>
  renameable.has(entry.element.tagName.toLowerCase());

export const countCodePoints = (value: string): number => [...value].length;

/**
 * Give one object a name, or clear it with a blank value: one undo step for an actual change, none
 * otherwise. Only the attribute changes; text content, ID, href, title and geometry stay as they are.
 */
export const renameObject = (element: Element, value: string): boolean => {
  const name = value.trim();

  if (countCodePoints(name) > NAME_LIMIT) return false;

  const command = changeAttribute(element, { [NAME_ATTRIBUTE]: name || null });

  if (!command) return false;

  undoManager.addCommandToHistory(command);

  return true;
};
