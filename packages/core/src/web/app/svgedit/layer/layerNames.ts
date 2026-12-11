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

/**
 * The display name of a layer group. Read from the title, the record every version of the app keeps up to
 * date: an older version that renamed the layer left a stale verbal-name attribute behind, which the
 * next identification rewrites.
 */
export const getLayerGroupDisplayName = (group: Element): string =>
  toDisplayLayerName(group.querySelector('title')?.textContent ?? '');

/**
 * Write both names on a layer group for the canvas it belongs to, without history: the title gets the
 * logical name, and the verbal-name attribute is set off the first canvas and removed on it.
 * @returns the logical name
 */
export const writeLayerGroupNames = (group: Element, displayName: string, canvasId: string): string => {
  const logicalName = toLogicalLayerName(displayName, canvasId);
  const title = group.querySelector('title');

  if (title && title.textContent !== logicalName) title.textContent = logicalName;

  if (canvasId === FIRST_CANVAS_ID) {
    group.removeAttribute(LAYER_VERBAL_NAME_ATTR);
  } else if (group.getAttribute(LAYER_VERBAL_NAME_ATTR) !== displayName) {
    group.setAttribute(LAYER_VERBAL_NAME_ATTR, displayName);
  }

  return logicalName;
};
