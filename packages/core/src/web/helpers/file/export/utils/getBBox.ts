import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { getCanvasMaskCss, withCanvasMask } from '@core/app/svgedit/canvases/mask';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';

/**
 * Get the actual bounding box of the SVG content,
 * use canvas image raster when content includes elements with `data-pass-through="1"`.
 * @param canvasId in a multi-canvas document, the canvas to measure (the active one by default)
 * @param scope Job thumbnails omit layers with zero executions. Covers and origin calculations keep their own rules.
 * @returns The actual bounding box of the SVG content, including elements with `data-pass-through="1"`.
 */
export async function getSvgContentActualBBox(
  shouldSwitchSymbol = true,
  canvasId = useCanvasesStore.getState().activeCanvasId,
  scope: 'document' | 'job' = 'document',
): Promise<DOMRect> {
  const svgcontent = document.getElementById('svgcontent') as unknown as SVGSVGElement;
  const enabled = scope === 'job' ? ':not([data-repeat="0"])' : '';
  const passThroughElements = Array.from(
    svgcontent.querySelectorAll(
      `g.layer${getCanvasLayerSelector(canvasId)}:not([display="none"])${enabled} [data-pass-through="1"]`,
    ),
  );

  const displays = passThroughElements.map((elem) => elem.getAttribute('display'));
  let bbox: DOMRect;

  try {
    passThroughElements.forEach((elem) => elem.setAttribute('display', 'none'));

    // The editor shows one canvas at a time. Measure the requested one as if it were shown.
    const { canvases } = useCanvasesStore.getState();

    let mask = getCanvasMaskCss(canvasId, canvases[0].id, canvases.length > 1);

    if (scope === 'job') {
      mask += '#svgcontent > g.layer[data-repeat="0"] { display: none !important; }';

      // A multi-selection is a sibling of the layers and belongs only to the visible canvas.
      if (canvasId !== useCanvasesStore.getState().activeCanvasId) {
        mask += '#svgcontent > [data-tempgroup="true"] { display: none !important; }';
      }
    }

    bbox = withCanvasMask(mask, () => svgcontent.getBBox());
  } finally {
    passThroughElements.forEach((elem, index) => {
      const display = displays[index];

      if (display === null) elem.removeAttribute('display');
      else elem.setAttribute('display', display);
    });
  }

  if (passThroughElements.length > 0) {
    const { height, minY, width } = workareaManager;
    const svgDefs = findDefs();

    let svgString: string;

    try {
      if (shouldSwitchSymbol) symbolMaker.switchImageSymbolForAll(false);

      svgString = `
      <svg
        width="${width}"
        height="${height}"
        viewBox="0 ${minY} ${width} ${height}"
        xmlns:svg="http://www.w3.org/2000/svg"
        xmlns="http://www.w3.org/2000/svg"
        xmlns:xlink="http://www.w3.org/1999/xlink"
      >
        ${svgDefs.outerHTML}
        ${passThroughElements.map((el) => el.outerHTML).join('')}
      </svg>`;
    } finally {
      if (shouldSwitchSymbol) symbolMaker.switchImageSymbolForAll(true);
    }

    const canvas = await svgStringToCanvas(svgString, width, height);
    const ctx = canvas.getContext('2d');

    if (ctx) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let top = -1;
      let left = -1;
      let right = -1;
      let bottom = -1;

      for (let y = 0; y < imgData.height; y++) {
        for (let x = 0; x < imgData.width; x++) {
          const alpha = imgData.data[(y * imgData.width + x) * 4 + 3];

          if (alpha > 0) {
            if (top === -1) top = y;

            if (left === -1 || x < left) left = x;

            if (right === -1 || x > right) right = x;

            if (bottom === -1 || y > bottom) bottom = y;
          }
        }
      }

      if (top !== -1) {
        // Pixel indices denote the start of a cell. The workarea origin translates both Y edges.
        const empty = bbox.width === 0 && bbox.height === 0;
        const x = empty ? left : Math.min(bbox.x, left);
        const y = empty ? top + minY : Math.min(bbox.y, top + minY);
        const xEnd = empty ? right + 1 : Math.max(bbox.x + bbox.width, right + 1);
        const yEnd = empty ? bottom + 1 + minY : Math.max(bbox.y + bbox.height, bottom + 1 + minY);

        bbox.x = x;
        bbox.y = y;
        bbox.width = xEnd - x;
        bbox.height = yEnd - y;
      }
    }
  }

  return bbox;
}
