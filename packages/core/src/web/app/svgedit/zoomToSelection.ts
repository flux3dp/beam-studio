import constant from '@core/app/actions/beambox/constant';
import layoutConstants from '@core/app/constants/layout-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import selectionManager from '@core/app/svgedit/selection';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';

/** Displayed zoom never goes above 200%; the internal ratio is the displayed one divided by dpmm. */
const MAX_ZOOM = 2 / constant.dpmm;
const MIN_ZOOM = 0.05;

/** (CSS px) room kept around the selection so that its handles and the floating UI stay clear */
const getMargins = (): { bottom: number; left: number; right: number; top: number } =>
  window.innerWidth > 600
    ? { bottom: 120, left: 56, right: 56, top: 56 }
    : { bottom: 100, left: 48, right: 48, top: 48 };

/**
 * View > Zoom to Selection: zoom (up to 200%) and scroll so the selected objects, with their
 * handles, are inside the visible canvas. Selection, history and the document are untouched.
 */
export const zoomToSelection = (): void => {
  const elements = selectionManager.getSelectedElements() as SVGGraphicsElement[];
  const workareaElem = document.getElementById('workarea');

  if (!elements.length || !workareaElem) return;

  const bbox = getBBoxFromElements(elements, { ignoreRotation: false, withStroke: true });
  const isMeasurable = (value: number) => Number.isFinite(value) && value > 0;

  if (!isMeasurable(bbox.width) && !isMeasurable(bbox.height)) return;

  const rulerWidth = useGlobalPreferenceStore.getState().show_rulers ? layoutConstants.rulerWidth : 0;
  const margins = getMargins();
  const insetLeft = rulerWidth + margins.left;
  const insetTop = rulerWidth + margins.top;
  const insetWidth = workareaElem.clientWidth - rulerWidth - margins.left - margins.right;
  const insetHeight = workareaElem.clientHeight - rulerWidth - margins.top - margins.bottom;

  if (insetWidth <= 0 || insetHeight <= 0) return;

  // a straight line only has one size to fit
  const ratios = [
    isMeasurable(bbox.width) ? insetWidth / bbox.width : Infinity,
    isMeasurable(bbox.height) ? insetHeight / bbox.height : Infinity,
  ];
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, ...ratios));

  workareaManager.zoom(zoom);

  const svgcontent = document.getElementById('svgcontent');
  const contentX = Number.parseFloat(svgcontent?.getAttribute('x') ?? '0');
  const contentY = Number.parseFloat(svgcontent?.getAttribute('y') ?? '0');
  const centerX = contentX + (bbox.x + bbox.width / 2) * zoom;
  const centerY = contentY + (bbox.y + bbox.height / 2) * zoom;

  // the browser clamps the scroll position to the scrollable range
  workareaElem.scrollLeft = centerX - (insetLeft + insetWidth / 2);
  workareaElem.scrollTop = centerY - (insetTop + insetHeight / 2);
};

export default zoomToSelection;
