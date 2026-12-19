import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { splitIntoUnits } from '@core/app/svgedit/group/crossLayerGroup';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getArrangeSelection } from '@core/app/svgedit/operations/arrangeSelection';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';

import { type Arrangement, type Issue, planArrangement } from './geometry';

const editable = (elem: Element) => {
  const layer = layerManager.getLayerElementByName(elem.getAttribute('data-original-layer') ?? '');

  return (
    layer &&
    isLayerOnCanvas(layer) &&
    !layer.matches('[data-lock="true"], [display="none"]') &&
    !elem.matches('[visibility="hidden"], [display="none"], [data-lock="true"]')
  );
};

export const measureUnits = (group: Element) => {
  const children = getArrangeSelection(group) as SVGGraphicsElement[];

  // A pending transform on the temporary selection has not been pushed to the children yet.
  if (!group.isConnected || group.getAttribute('transform') || !children.every(editable)) return [];

  return splitIntoUnits(children).map((elements) => ({
    box: getBBoxFromElements(elements, { ignoreRotation: false, useShapeBounds: true }),
    elements,
  }));
};

export const applyArrangement = (
  group: Element,
  expected: ReturnType<typeof measureUnits>,
  action: Arrangement,
): Issue | null => {
  if (selectionManager.getSelectedElements()[0] !== group) return 'unavailable';

  const current = measureUnits(group);

  if (
    current.length !== expected.length ||
    current.some(
      ({ elements }, i) =>
        elements.length !== expected[i].elements.length || elements.some((el, j) => el !== expected[i].elements[j]),
    )
  ) {
    return 'unavailable';
  }

  const deltas = planArrangement(
    current.map(({ box }) => box),
    workareaManager.boundary,
    action,
  );

  if (!Array.isArray(deltas)) return deltas;

  const dx: number[] = [];
  const dy: number[] = [];
  const moving: SVGElement[] = [];

  current.forEach(({ elements }, index) => {
    const { x, y } = deltas[index];

    if (!x && !y) return;

    for (const elem of elements) {
      moving.push(elem);
      dx.push(x);
      dy.push(y);
    }
  });

  if (!moving.length) return null;

  // Releasing the temporary group reverses its children. Move by element identity, once for all layers.
  selectionManager.getSelectedElements(true);

  try {
    moveElements(dx, dy, moving);
  } finally {
    selectionManager.tempGroupSelectedElements();
  }

  return null;
};
