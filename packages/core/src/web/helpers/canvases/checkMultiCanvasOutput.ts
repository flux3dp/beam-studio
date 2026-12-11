import alertCaller from '@core/app/actions/alert-caller';
import { isMultiCanvasDocument } from '@core/app/stores/canvases/canvasesStore';
import i18n from '@core/helpers/i18n';

/** The machine and file outputs of a document, each gated separately while its canvas scope lands */
export type CanvasOutputRoute = 'export-image' | 'frame' | 'go' | 'path-preview' | 'task-export' | 'time-estimate';

/** Outputs that prepare the active canvas of a multi-canvas document (docs/prd/multi-canvas.md, Rollout) */
const scopedRoutes = new Set<CanvasOutputRoute>(['frame', 'go', 'task-export']);

/**
 * Whether an output can run on the open document. A multi-canvas document is refused, with a
 * message, by an output that cannot yet limit itself to the active canvas, so no route ever sends
 * the artwork of two canvases together. A single-canvas document always passes.
 */
export const checkMultiCanvasOutput = (route: CanvasOutputRoute): boolean => {
  if (!isMultiCanvasDocument() || scopedRoutes.has(route)) return true;

  alertCaller.popUp({
    id: 'multi-canvas-output-unavailable',
    message: i18n.lang.beambox.right_panel.canvas_panel.output_unavailable,
  });

  return false;
};

export default checkMultiCanvasOutput;
