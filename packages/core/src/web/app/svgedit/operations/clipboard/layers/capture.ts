import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { CANVAS_ID_ATTR } from '@core/app/svgedit/canvases/constants';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { getData } from '@core/helpers/layer/layer-config-helper';
import type { ConfigKeyTypeMap } from '@core/interfaces/ILayerConfig';

export type Settings = Pick<ConfigKeyTypeMap, 'dpi' | 'power' | 'repeat' | 'speed'>;

export interface CopiedLayer {
  color: string;
  group: SVGGElement;
  items: Array<{ bounds: ReturnType<typeof getBBox>; element: SVGElement }>;
  name: string;
  settings: Settings;
}

export interface LayerCopy {
  generation: number;
  layers: CopiedLayer[];
  root: WeakRef<Element>;
  signature: string;
  sourceId: string;
  standard: boolean;
  unsupported: number;
}

export const standardMode = (): boolean => {
  const state = useDocumentStore.getState();

  return (
    state.workarea === 'fbm1' &&
    !state.borderless &&
    !state.rotary_mode &&
    !state['enable-diode'] &&
    !state['enable-autofocus'] &&
    !state['pass-through']
  );
};

const supportedData = new Set([
  'data-line-spacing',
  'data-object-name',
  'data-original-layer',
  'data-origin-layer',
  'data-ratiofixed',
  'data-verti',
]);

const plainObject = (element: Element): boolean => {
  if (element.tagName === 'text') {
    if (
      element.childElementCount !== 1 ||
      element.firstElementChild?.tagName !== 'tspan' ||
      element.firstElementChild.childElementCount ||
      !element.textContent ||
      /[\r\n\u0085]/.test(element.textContent)
    ) {
      return false;
    }
  } else if (element.tagName !== 'rect' || element.childElementCount) {
    return false;
  }

  return [element, ...element.children].every(
    (node) =>
      !node.matches('[href], [mask], [clip-path], [filter], .lock, [visibility="hidden"], [display="none"]') &&
      Array.from(node.attributes).every(
        ({ localName, name, value }) =>
          localName !== 'href' && !/url\s*\(/i.test(value) && (!name.startsWith('data-') || supportedData.has(name)),
      ),
  );
};

/** Called after releasing a temporary selection, while the real parents and transforms are available. */
export const captureLayers = (elements: Element[]): Omit<LayerCopy, 'signature'> | undefined => {
  const root = document.getElementById('svgcontent');

  if (!root || !elements.length) return;

  const { activeCanvasId: sourceId, canvases } = useCanvasesStore.getState();
  const result: Omit<LayerCopy, 'signature'> = {
    generation: getDocumentGeneration(),
    layers: [],
    root: new WeakRef(root),
    sourceId,
    standard: standardMode(),
    unsupported: 0,
  };

  if (!result.standard) return result;

  const selected = new Set(elements);
  const groups = new Set<Node | null>(elements.map((element) => element.parentNode));

  // DOM order is authoritative. Selection order may change after regrouping or a marquee selection.
  result.unsupported = selected.size;

  for (const group of root.querySelectorAll<SVGGElement>(':scope > g.layer')) {
    if (
      !groups.has(group) ||
      (group.getAttribute(CANVAS_ID_ATTR) ?? canvases[0].id) !== sourceId ||
      group.matches('[display="none"], [data-lock="true"], .lock')
    ) {
      continue;
    }

    const name = group.querySelector(':scope > title')?.textContent;

    if (!name) continue;

    const items: CopiedLayer['items'] = [];

    for (const element of group.children) {
      if (!selected.has(element) || !plainObject(element)) continue;

      const clone = element.cloneNode(true) as SVGElement;

      clone.removeAttribute('data-original-layer');
      clone.removeAttribute('data-origin-layer');
      items.push({ bounds: getBBox(element as SVGElement, { ignoreRotation: false }), element: clone });
      result.unsupported -= 1;
    }

    if (items.length) {
      const snapshot = group.cloneNode(false) as SVGGElement;

      // The exporter computes density from the copied DPI for each job.
      snapshot.removeAttribute('data-dpmm');
      result.layers.unshift({
        color: getData(group, 'color') ?? '',
        group: snapshot,
        items,
        name: toDisplayLayerName(name),
        settings: {
          dpi: getData(group, 'dpi')!,
          power: getData(group, 'power')!,
          repeat: getData(group, 'repeat')!,
          speed: getData(group, 'speed')!,
        },
      });
    }
  }

  return result;
};
