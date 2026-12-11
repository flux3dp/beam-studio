import { CanvasElements } from '@core/app/constants/canvasElements';
import layerManager from '@core/app/svgedit/layer/layerManager';

/**
 * What Smart Nest arranges when nothing is selected: every object on the shown, unlocked layers of
 * the canvas being edited. Another canvas of the document is never touched.
 */
const getNestElements = (): SVGElement[] =>
  layerManager.getAllLayers().flatMap((layerObject) => {
    const layer = layerObject.getGroup();

    if (layer.getAttribute('display') === 'none' || layer.getAttribute('data-lock') === 'true') return [];

    const defElems: ReadonlyArray<string> = CanvasElements.defElems;

    return (Array.from(layer.children) as SVGElement[]).filter((child) => !defElems.includes(child.nodeName));
  });

export default getNestElements;
