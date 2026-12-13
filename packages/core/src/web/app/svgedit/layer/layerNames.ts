/**
 * The two names of a layer (docs/prd/multi-canvas.md, "Layer names").
 *
 * - The **display name** is what people see and type: "Layer 1", "Cut". It is unique within its canvas,
 *   so two canvases can each have a "Layer 1".
 * - The **logical name**, the text of the group's `<title>`, is the key every lookup, selection, history
 *   step and output uses, and stays unique in the whole document. On the implicit first canvas (`c0`) it
 *   is the display name itself, so single-canvas documents and files are exactly as before. On any other
 *   canvas it is the display name, {@link LAYER_CANVAS_SPLITTER} and the canvas ID, and the group also
 *   carries the display name in {@link LAYER_VERBAL_NAME_ATTR} for readers of the file.
 *
 * A display name never contains the splitter, so the display name can always be read back from the
 * logical one, and a logical name with no splitter is a display name on `c0`.
 */
import { FIRST_CANVAS_ID } from '@core/app/svgedit/canvases/constants';
import { isValidCanvasId } from '@core/app/svgedit/canvases/registry';

export const LAYER_VERBAL_NAME_ATTR = 'data-layer-verbal-name';

export const LAYER_CANVAS_SPLITTER = '@@';

const SPLITTER_RUN = /@{2,}/g;

/** The display name of a logical (or display) name: without a trailing splitter and canvas ID */
export const toDisplayLayerName = (name: string): string => {
  // the last splitter: a display name may end with "@" ("x@" on another canvas is "x@@@c-…")
  const index = name.lastIndexOf(LAYER_CANVAS_SPLITTER);

  if (index < 0 || !isValidCanvasId(name.slice(index + LAYER_CANVAS_SPLITTER.length))) return name;

  return name.slice(0, index);
};

/** The logical name of a layer shown as `displayName` on the canvas `canvasId` */
export const toLogicalLayerName = (displayName: string, canvasId: string): string =>
  canvasId === FIRST_CANVAS_ID ? displayName : `${displayName}${LAYER_CANVAS_SPLITTER}${canvasId}`;

/** A name typed or brought in from a file, made a valid display name: no splitter inside it */
export const sanitizeDisplayLayerName = (name: string): string => name.replace(SPLITTER_RUN, '@');

/** The canvas IDs Beam Studio generates (`registry.ts`), `c-<uuid>` with an optional `-<n>` */
const GENERATED_KEY_SUFFIX = /@@c-[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}(?:-\d+)?$/;

/**
 * The display name stored in a layer title read from a file, for a group on canvas `canvasId`. A suffix is
 * a key only when it names that canvas, or is an ID Beam Studio generated (a key whose canvas tag an
 * older version dropped); anything else is part of the name, as an older version allowed ("Mark@@rough"
 * is the display name "Mark@rough", not "Mark").
 */
export const decodeLayerTitle = (title: string, canvasId: string): string => {
  const ownSuffix = `${LAYER_CANVAS_SPLITTER}${canvasId}`;

  if (canvasId !== FIRST_CANVAS_ID && title.endsWith(ownSuffix)) return title.slice(0, -ownSuffix.length);

  return title.replace(GENERATED_KEY_SUFFIX, '');
};

/**
 * The display name of a layer group on canvas `canvasId`. Read from the title, the record every version
 * of the app keeps up to date: an older version that renamed the layer left a stale verbal-name attribute
 * behind, which the next identification rewrites.
 */
export const getLayerGroupDisplayName = (group: Element, canvasId: string): string =>
  decodeLayerTitle(group.querySelector<SVGTitleElement>(':scope > title')?.textContent ?? '', canvasId);

/**
 * The display name meant by a name a caller gives for a layer on canvas `canvasId`, the same for creating
 * a layer, renaming one and reading one from a file: a logical name of that canvas stands for its display
 * name, and a splitter left inside becomes "@" ("Ink@@c-123" from a DXF file is "Ink@c-123").
 */
export const normalizeDisplayLayerName = (name: string, canvasId: string): string =>
  sanitizeDisplayLayerName(decodeLayerTitle(name, canvasId));

/**
 * Write both names on a layer group for the canvas it belongs to, without history: the title gets the
 * logical name (a group without a title gets one first), and the verbal-name attribute is set off the
 * first canvas and removed on it.
 * @returns the logical name
 */
export const writeLayerGroupNames = (group: Element, displayName: string, canvasId: string): string => {
  const logicalName = toLogicalLayerName(displayName, canvasId);
  let title = group.querySelector<SVGTitleElement>(':scope > title');

  if (!title) {
    title = group.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'title');
    group.prepend(title);
  }

  if (title.textContent !== logicalName) title.textContent = logicalName;

  if (canvasId === FIRST_CANVAS_ID) {
    group.removeAttribute(LAYER_VERBAL_NAME_ATTR);
  } else if (group.getAttribute(LAYER_VERBAL_NAME_ATTR) !== displayName) {
    group.setAttribute(LAYER_VERBAL_NAME_ATTR, displayName);
  }

  return logicalName;
};

/** Elements that remember the layer they came from, for ungrouping (`svgcanvas.ts`, `SelectionManager.ts`) */
export const ORIGINAL_LAYER_ATTR = 'data-original-layer';

/**
 * Point the elements under `root` that remember a layer (a group's members, `data-original-layer`) at the
 * layer's new logical name, after layers changed theirs (rename, move to another canvas, loading). Without
 * it, ungrouping would put a member in the group's layer, or in another layer that now has the old name.
 * Not a history step: callers that need one record the returned changes.
 * @param newKeyOf the new logical name for an element's old one, or undefined to leave it
 * @returns the changed elements with their old values
 */
export const remapOriginalLayers = (
  root: Element,
  newKeyOf: (oldKey: string, element: Element) => string | undefined,
): Array<{ element: Element; oldValue: string }> => {
  const changed: Array<{ element: Element; oldValue: string }> = [];

  root.querySelectorAll(`[${ORIGINAL_LAYER_ATTR}]`).forEach((element) => {
    const oldValue = element.getAttribute(ORIGINAL_LAYER_ATTR)!;
    const newValue = newKeyOf(oldValue, element);

    if (newValue === undefined || newValue === oldValue) return;

    element.setAttribute(ORIGINAL_LAYER_ATTR, newValue);
    changed.push({ element, oldValue });
  });

  return changed;
};
