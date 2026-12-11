/**
 * Multiple canvases in one document (docs/prd/multi-canvas.md, "Data contracts").
 *
 * A canvas is a set of top-level layer groups. A group with no `data-canvas-id` belongs to the
 * first canvas of the ordered registry; every group of another canvas carries that canvas's ID.
 * The registry (names and order) is one optional `<metadata class="beam-canvases">` direct child of
 * `#svgcontent`, written only once the document has more than one canvas or a renamed sole canvas.
 */

export const CANVAS_ID_ATTR = 'data-canvas-id';

export const CANVAS_METADATA_CLASS = 'beam-canvases';

export const CANVAS_METADATA_VERSION = 1;

/** The ID of the implicit first canvas of a document that never had a registry */
export const FIRST_CANVAS_ID = 'c0';

export interface CanvasRecord {
  id: string;
  name: string;
}
