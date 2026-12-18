import constant from '@core/app/actions/beambox/constant';
import selectionManager from '@core/app/svgedit/selection';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager, { getCanvasViewport } from '@core/app/svgedit/workarea';
import { getScreenDpmm } from '@core/helpers/screenDpmm';

const MIN_ZOOM = 0.05;

const getSelectionFrame = () => {
  const elements = selectionManager.getSelectedElements() as SVGGraphicsElement[];
  const area = document.getElementById('workarea');

  if (!elements.length || !area) return null;

  const bbox = getBBoxFromElements(elements, { ignoreRotation: false, withStroke: true });

  if (!Object.values(bbox).every(Number.isFinite) || (!bbox.width && !bbox.height)) return null;

  // Use the same visible region as Fit to Window, including rulers and wrapped controls.
  const viewport = getCanvasViewport(document.getElementById('workarea-container') ?? area);
  const bounds = area.getBoundingClientRect();
  const width = viewport.right - viewport.left;
  const height = viewport.bottom - viewport.top;

  if (width <= 0 || height <= 0) return null;

  return {
    area,
    bbox,
    centerX: viewport.left - bounds.left + width / 2,
    centerY: viewport.top - bounds.top + height / 2,
    height,
    width,
  };
};

const centerSelection = (frame: NonNullable<ReturnType<typeof getSelectionFrame>>, zoom: number): void => {
  const { area, bbox, centerX, centerY } = frame;

  workareaManager.zoom(zoom);

  // The SVG origin moves when the work area is rescaled. Read it after zooming.
  const svgcontent = document.getElementById('svgcontent');
  const contentX = Number.parseFloat(svgcontent?.getAttribute('x') ?? '0');
  const contentY = Number.parseFloat(svgcontent?.getAttribute('y') ?? '0');

  area.scrollLeft = contentX + (bbox.x + bbox.width / 2) * zoom - centerX;
  area.scrollTop = contentY + (bbox.y + bbox.height / 2) * zoom - centerY;
};

/** Keep the chosen level for +/- and percentage presets, even when it exceeds the fit level. */
export const zoomAroundSelection = (zoom: number): void => {
  const frame = getSelectionFrame();

  if (frame) centerSelection(frame, Math.max(MIN_ZOOM, zoom));
  else workareaManager.zoom(zoom);
};

/** Fit with handle clearance, capped at the same 200% shown in the zoom menu. */
export const zoomToSelection = (): void => {
  const frame = getSelectionFrame();

  if (!frame) return;

  const { bbox, height, width } = frame;
  const padding = Math.min(width <= 600 ? 48 : 56, width / 4, height / 4);
  const maxZoom = (2 * getScreenDpmm()) / constant.dpmm;
  // A horizontal or vertical line only constrains one dimension.
  const fitX = bbox.width ? (width - 2 * padding) / bbox.width : Infinity;
  const fitY = bbox.height ? (height - 2 * padding) / bbox.height : Infinity;

  centerSelection(frame, Math.max(MIN_ZOOM, Math.min(maxZoom, fitX, fitY)));
};

export default zoomToSelection;
