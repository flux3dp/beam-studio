import NS from '@core/app/constants/namespaces';
import { BITMAP_USE } from '@core/app/svgedit/bitmapInstances/model';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';

/**
 * convertBitmapToInfilledRect
 * simplify bitmap to infilled rect when calculating contours
 */
const convertBitmapToInfilledRect = (): (() => void) => {
  const svgcontent = document.getElementById('svgcontent');

  if (!svgcontent) {
    return () => {};
  }

  // a frame of a multi-canvas document outlines the active canvas only
  const canvasSelector = getCanvasLayerSelector();
  const images = canvasSelector
    ? svgcontent.querySelectorAll(`:scope > g.layer${canvasSelector} :is(image, ${BITMAP_USE})`)
    : svgcontent.querySelectorAll(`image, ${BITMAP_USE}`);
  const oldElemMap: Array<{ elem: Element; nextSibling: Node | null; parentNode: Node | null }> = [];
  const newElems: Element[] = [];

  images.forEach((elem) => {
    const rect = document.createElementNS(NS.SVG, 'rect');

    ['x', 'y', 'width', 'height', 'transform'].forEach((attr) => {
      const value = elem.getAttribute(attr);

      if (value) {
        rect.setAttribute(attr, value);
      }
    });
    rect.setAttribute('fill', '#000');
    rect.setAttribute('fill-opacity', '1');
    elem.parentNode?.insertBefore(rect, elem);
    newElems.push(rect);
    oldElemMap.unshift({ elem, nextSibling: elem.nextSibling, parentNode: elem.parentNode });
    elem.remove();
  });

  const revert = () => {
    oldElemMap.forEach(({ elem, nextSibling, parentNode }) => {
      if (nextSibling) {
        parentNode!.insertBefore(elem, nextSibling);
      } else {
        parentNode!.appendChild(elem);
      }
    });
    newElems.forEach((elem) => elem.remove());
  };

  return revert;
};

export default convertBitmapToInfilledRect;
