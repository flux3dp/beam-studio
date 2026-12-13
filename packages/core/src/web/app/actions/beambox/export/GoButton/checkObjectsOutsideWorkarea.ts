import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { kerfObjectsOutside } from '@core/app/svgedit/kerf/jobScene';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import { getData } from '@core/helpers/layer/layer-config-helper';

// layer children that are not artwork
const nonDrawableTags = new Set([
  'clipPath',
  'defs',
  'desc',
  'filter',
  'linearGradient',
  'marker',
  'mask',
  'metadata',
  'pattern',
  'radialGradient',
  'style',
  'symbol',
  'title',
]);

// touching an edge counts as inside
const EPSILON = 1e-6;

/** Whether a layer's artwork is sent to the machine: not a reference, repeated, not the PDF-only UV print module. */
const isOutputLayer = (layer: Element): boolean =>
  !getData(layer, 'ref') && getData(layer, 'repeat') !== 0 && getData(layer, 'module') !== LayerModule.UV_PRINT;

/**
 * Counts the top-level artwork objects of visible output layers (locked ones included) whose
 * geometry (transformed, before any export clamping) extends beyond the current work area,
 * expansions included. An object whose bounds cannot be measured counts as inside.
 *
 * The outline's width is left out on purpose: shapes carry a 1 px hairline that is not part of the
 * job (the laser follows the path itself), and adding half of it made every shape drawn exactly on
 * an edge count as outside.
 */
export const countObjectsOutsideWorkarea = (): number => {
  const { height, minY, width } = workareaManager;
  const maxY = minY + height;
  let count = 0;

  document
    .querySelectorAll(`#svgcontent > g.layer${getCanvasLayerSelector()}:not([display="none"])`)
    .forEach((layer) => {
      if (!isOutputLayer(layer)) return;

      const overflow = kerfObjectsOutside(
        layer,
        workareaManager.model,
        ({ x, y }) => x < -EPSILON || y < minY - EPSILON || x > width + EPSILON || y > maxY + EPSILON,
      );

      Array.from(layer.children).forEach((elem) => {
        if (nonDrawableTags.has(elem.tagName) || elem.getAttribute('display') === 'none') return;

        if (overflow.has(elem)) {
          count += 1;

          return;
        }

        const bbox = getBBoxFromElements([elem as SVGGraphicsElement], { ignoreRotation: false, withStroke: false });

        if (![bbox?.x, bbox?.y, bbox?.width, bbox?.height].every(Number.isFinite)) return;

        // nothing to measure (e.g. an empty group); a horizontal or vertical line still has one side
        if (bbox.width === 0 && bbox.height === 0) return;

        if (
          bbox.x < -EPSILON ||
          bbox.y < minY - EPSILON ||
          bbox.x + bbox.width > width + EPSILON ||
          bbox.y + bbox.height > maxY + EPSILON
        ) {
          count += 1;
        }
      });
    });

  return count;
};
