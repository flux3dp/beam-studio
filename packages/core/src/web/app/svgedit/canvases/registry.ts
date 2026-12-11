/**
 * Reading, repairing and writing the canvas registry of a document (docs/prd/multi-canvas.md,
 * "Read and repair"). Pure DOM helpers: no layer or history state lives here.
 */
import { v4 as uuidv4 } from 'uuid';

import NS from '@core/app/constants/namespaces';

import type { CanvasRecord } from './constants';
import { CANVAS_ID_ATTR, CANVAS_METADATA_CLASS, CANVAS_METADATA_VERSION, FIRST_CANVAS_ID } from './constants';

/** IDs are opaque, case-sensitive tokens; anything else in a tag is recovered under a new ID */
const VALID_ID = /^[\w-]{1,64}$/;

export const isValidCanvasId = (id: unknown): id is string => typeof id === 'string' && VALID_ID.test(id);

/** The feature's own `<metadata class="beam-canvases">`, a direct child of the scene root */
export const findCanvasMetadata = (root: Element): Element | null => {
  for (const child of Array.from(root.children ?? [])) {
    if (child.tagName.toLowerCase() === 'metadata' && child.classList.contains(CANVAS_METADATA_CLASS)) return child;
  }

  return null;
};

type ParsedMetadata =
  | { kind: 'future' }
  | { kind: 'none' }
  | { kind: 'records'; records: Array<{ id?: unknown; name?: unknown }> }
  | { kind: 'unreadable' };

export const parseCanvasMetadata = (text: null | string | undefined): ParsedMetadata => {
  if (text === null || text === undefined) return { kind: 'none' };

  try {
    const data: unknown = JSON.parse(text);

    if (!data || typeof data !== 'object') return { kind: 'unreadable' };

    const { canvases, version } = data as { canvases?: unknown; version?: unknown };

    if (!Array.isArray(canvases)) return { kind: 'unreadable' };

    if (typeof version === 'number' && version > CANVAS_METADATA_VERSION) return { kind: 'future' };

    return {
      kind: 'records',
      records: canvases.filter((r): r is { id?: unknown; name?: unknown } => Boolean(r) && typeof r === 'object'),
    };
  } catch {
    return { kind: 'unreadable' };
  }
};

export const serializeCanvasRecords = (records: CanvasRecord[]): string =>
  JSON.stringify({
    canvases: records.map(({ id, name }) => ({ id, name })),
    version: CANVAS_METADATA_VERSION,
  });

/** The canvas a top-level layer group belongs to: its tag, or the first canvas when untagged */
export const getGroupCanvasId = (group: Element, firstCanvasId: string): string =>
  group.getAttribute(CANVAS_ID_ATTR) || firstCanvasId;

/** A new `c-<uuid>` ID that is not in `existing` */
export const generateCanvasId = (existing: Iterable<string>): string => {
  const taken = new Set(existing);
  let id = `c-${uuidv4().toLowerCase()}`;

  for (let i = 2; taken.has(id); i += 1) id = `c-${uuidv4().toLowerCase()}-${i}`;

  return id;
};

/**
 * The lowest free default name: `format(1)`, `format(2)`… that no other canvas uses.
 * @param format turns a number into the localized default name ("Canvas 2" / "畫布 2")
 */
export const getNextCanvasName = (names: Iterable<string>, format: (n: number) => string): string => {
  const taken = new Set(names);
  let n = 1;

  while (taken.has(format(n))) n += 1;

  return format(n);
};

export interface CanvasRegistryResult {
  canvases: CanvasRecord[];
  /** Canvases that own no layer group; the caller gives each one an empty layer */
  emptyCanvasIds: string[];
  /** The stored registry could not be used as-is (missing, damaged or newer) and was rebuilt */
  recovered: boolean;
}

/**
 * Build the ordered canvases of a freshly prepared or resynced root, repairing the tags of its
 * layer groups in memory: an empty tag or one naming the first canvas is removed, a malformed tag
 * is replaced by one recovered ID per distinct raw value. Never guesses ownership from colour,
 * title or geometry; an untagged group always belongs to the first canvas.
 *
 * @param root the `#svgcontent` element
 * @param groups the top-level layer groups, in DOM order
 * @param formatDefaultName the localized default name for the n-th canvas ("Canvas n")
 */
export const readCanvasRegistry = (
  root: Element,
  groups: Element[],
  formatDefaultName: (n: number) => string,
): CanvasRegistryResult => {
  const parsed = parseCanvasMetadata(findCanvasMetadata(root)?.textContent);
  const records: CanvasRecord[] = [];
  let recovered = parsed.kind === 'unreadable' || parsed.kind === 'future';

  if (parsed.kind === 'records') {
    const seen = new Set<string>();

    parsed.records.forEach(({ id, name }) => {
      if (!isValidCanvasId(id) || seen.has(id)) {
        recovered = true;

        return;
      }

      seen.add(id);
      records.push({ id, name: typeof name === 'string' ? name.trim() : '' });
    });
  }

  if (records.length === 0) records.push({ id: FIRST_CANVAS_ID, name: '' });

  const ids = new Set(records.map(({ id }) => id));
  const recoveredIds = new Map<string, string>();
  const owners = new Set<string>();

  groups.forEach((group) => {
    const raw = group.getAttribute(CANVAS_ID_ATTR);

    if (raw === null || raw === '') {
      if (raw === '') group.removeAttribute(CANVAS_ID_ATTR);

      owners.add(records[0].id);

      return;
    }

    let id = raw;

    if (!isValidCanvasId(raw)) {
      id = recoveredIds.get(raw) ?? generateCanvasId([...ids, ...recoveredIds.values()]);
      recoveredIds.set(raw, id);
      group.setAttribute(CANVAS_ID_ATTR, id);
      recovered = true;
    }

    if (!ids.has(id)) {
      // a tag the registry does not list: append it rather than losing its layers
      if (parsed.kind === 'records') recovered = true;

      records.push({ id, name: '' });
      ids.add(id);
    }

    if (id === records[0].id) group.removeAttribute(CANVAS_ID_ATTR);

    owners.add(id);
  });

  // missing or duplicate names get the lowest free default name
  const usedNames = new Set<string>();

  records.forEach((record) => {
    if (!record.name || usedNames.has(record.name)) {
      record.name = getNextCanvasName(
        [...usedNames, ...records.map(({ name }) => name).filter(Boolean)],
        formatDefaultName,
      );
    }

    usedNames.add(record.name);
  });

  return {
    canvases: records,
    emptyCanvasIds: records.filter(({ id }) => !owners.has(id)).map(({ id }) => id),
    recovered,
  };
};

/**
 * Whether a document with these canvases needs a stored registry. A sole implicit canvas with its
 * default name is a plain single-canvas file and gets no markup at all.
 */
export const needsCanvasMetadata = (canvases: CanvasRecord[], defaultFirstName: string): boolean =>
  canvases.length > 1 || canvases[0]?.id !== FIRST_CANVAS_ID || canvases[0]?.name !== defaultFirstName;

export const createCanvasMetadataElement = (doc: Document, records: CanvasRecord[]): Element => {
  const metadata = doc.createElementNS(NS.SVG, 'metadata');

  metadata.setAttribute('class', CANVAS_METADATA_CLASS);
  metadata.textContent = serializeCanvasRecords(records);

  return metadata;
};

/**
 * Take the canvas ownership out of artwork added to a document (an imported SVG that came from a
 * multi-canvas Beam Studio file): the tags and the registry belong to the document it came from;
 * the artwork lands on the canvas being edited.
 */
export const stripCanvasOwnership = (root: Element): void => {
  root.querySelectorAll(`[${CANVAS_ID_ATTR}]`).forEach((element) => element.removeAttribute(CANVAS_ID_ATTR));
  root.removeAttribute(CANVAS_ID_ATTR);
  root.querySelectorAll(`metadata.${CANVAS_METADATA_CLASS}`).forEach((element) => element.remove());
};
