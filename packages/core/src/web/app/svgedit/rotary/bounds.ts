import { hasPreviewPower } from '@core/app/components/beambox/PathPreview/previewLayer';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { curveBounds } from '@core/app/svgedit/text/curve/bounds';
import type { Box as Bounds } from '@core/app/svgedit/warp/utils/field';

export function includeBounds(el: SVGGraphicsElement, transform: DOMMatrix, box: Bounds) {
  const { height, width, x, y } =
    el.localName === 'text' && el.hasAttribute('data-textpath') ? curveBounds(el as SVGTextElement) : el.getBBox();

  for (const px of [x, x + width]) {
    for (const py of [y, y + height]) {
      const point = transform.transformPoint({ x: px, y: py });

      box.x = Math.min(box.x, point.x);
      box.y = Math.min(box.y, point.y);
      box.width = Math.max(box.width, point.x);
      box.height = Math.max(box.height, point.y);
    }
  }
}

export function isHidden(el: SVGElement) {
  // The editor container itself has visibility:hidden while preview is open.
  for (let node: Element | null = el; node && node.id !== 'svgcontent'; node = node.parentElement) {
    if (node.matches('defs,clipPath,mask,symbol,pattern')) return true;

    const style = (node as SVGElement).style;
    const opacity = style?.opacity || node.getAttribute('opacity');

    if (
      (style?.display || node.getAttribute('display')) === 'none' ||
      ['collapse', 'hidden'].includes(style?.visibility || node.getAttribute('visibility') || '') ||
      Number.parseFloat(opacity ?? '') === 0
    ) {
      return true;
    }
  }

  return false;
}

export function outputLayers(root: Element) {
  const selector = 'g.layer' + getCanvasLayerSelector() + ':not([data-repeat="0"],[data-ref="1"],[data-ref="true"])';

  return Array.from(root.querySelectorAll<SVGGElement>(selector)).filter(
    (layer) => !isHidden(layer) && hasPreviewPower(layer),
  );
}

// Capture the same centre as snapshot before any task-only outlines, rasterization or clipping.
export function measureArtwork(root: SVGSVGElement): Bounds {
  const inverse = root.getCTM()!.inverse();
  const bounds = { height: -Infinity, width: -Infinity, x: Infinity, y: Infinity };

  for (const layer of outputLayers(root)) {
    for (const item of layer.querySelectorAll<SVGGraphicsElement>(dashShapes + ',image,text,use')) {
      if (isHidden(item)) continue;

      const ctm = item.getCTM();
      const style = getComputedStyle(item);

      if (
        !ctm ||
        (item.matches(dashShapes + ',text') &&
          (style.fill === 'none' || Number.parseFloat(style.fillOpacity) === 0) &&
          (style.stroke === 'none' || Number(style.strokeOpacity) === 0))
      ) {
        continue;
      }

      includeBounds(item, DOMMatrix.fromMatrix(inverse.multiply(ctm)), bounds);
    }
  }

  const { height, width, x, y } = bounds;
  const w = Math.max(4, width - x);
  const h = Math.max(4, height - y);

  if (!Number.isFinite(x + y + height + width)) throw new Error('Missing artwork');

  return { height: h, width: w, x: (x + width - w) / 2, y: (y + height - h) / 2 };
}
