/**
 * The layer colour pill on a multi-canvas document (docs/prd/layer-color-bar.md and
 * docs/prd/multi-canvas.md, decision logs of 2026-12-11): the real applySwatch, layerManager and
 * canvasManager on a two-canvas document, with the layer helpers reduced to what they write.
 */
window.svgedit.transformlist = {
  getTransformList: () => ({ numberOfItems: 0 }),
  removeElementFromListMap: jest.fn(),
};
window.svgedit.utilities = {
  ...window.svgedit.utilities,
  getRotationAngleFromTransformList: () => 0,
};

const mockStack: any[] = [];
let mockPointer = 0;

jest.mock('@core/app/svgedit/history/undoManager', () => {
  const { recordCommandCanvas } = jest.requireActual('@core/app/svgedit/canvases/historyCanvas');

  return {
    addCommandToHistory: (cmd: any) => {
      mockStack.splice(mockPointer);
      mockStack.push(cmd);
      mockPointer = mockStack.length;
      recordCommandCanvas(cmd);
    },
    getNextRedoCommand: () => mockStack[mockPointer],
    getNextUndoCommand: () => mockStack[mockPointer - 1],
    redo: () => {
      if (mockPointer >= mockStack.length) return false;

      mockStack[mockPointer].apply();
      mockPointer += 1;

      return true;
    },
    undo: () => {
      if (mockPointer <= 0) return false;

      mockPointer -= 1;
      mockStack[mockPointer].unapply();

      return true;
    },
  };
});

let mockSelection: SVGElement[] = [];

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: () => {
    mockSelection = [];
  },
  getSelectedElements: () => mockSelection,
  multiSelect: (elements: SVGElement[]) => {
    mockSelection = elements;
  },
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: { WARNING: 'warning' },
}));
jest.mock('@core/app/stores/selectedElementStore', () => {
  const { create } = jest.requireActual('zustand');

  return {
    keepFocusDuring: (action: () => void) => action(),
    useSelectedElementStore: create(() => ({ selectedElement: null })),
  };
});
// the central mock does not notify subscribers; the pill re-renders from the real store
jest.mock('@core/app/stores/layer/layerStore', () => jest.requireActual('@core/app/stores/layer/layerStore'));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/text/textactions', () => ({ isEditing: false, toSelectMode: jest.fn() }));
jest.mock('@core/app/actions/canvas/clickSelect', () => ({ clickSelect: jest.fn() }));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ getMouseMode: () => 'select' }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/helpers/shortcuts', () => ({ isFocusingOnInputs: () => false, isInBaseScope: () => true }));
jest.mock('@core/app/components/dialogs/PrintAndCut/resumeConfigStore', () => ({
  useResumeConfigStore: { getState: () => ({ config: null }) },
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
// the attributes the real getData reads
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (group: Element, key: string) => {
    if (key === 'fullcolor') return group.getAttribute('data-fullcolor') === '1';

    if (key === 'module') return Number(group.getAttribute('data-module') || 15);

    return group.getAttribute(`data-${key}`) ?? undefined;
  },
}));

jest.mock('@core/helpers/layer/layer-helper', () => {
  const lm = () => jest.requireActual('@core/app/svgedit/layer/layerManager').layerManager;
  const getObjectLayer = (element: Element) => {
    const layer = element.closest('g.layer');

    return layer ? { elem: layer, title: layer.querySelector('title')?.textContent ?? '' } : null;
  };

  return {
    // what the real createLayer writes: the layer on the active canvas, its colour, and the parameters
    // of `configFrom` when given
    createLayer: (name: string, { configFrom, hexCode, parentCmd }: any) => {
      const layer = lm().createLayer(name, { parentCmd });
      const group = layer.getGroup();

      group.setAttribute('data-module', '15');

      if (configFrom) group.setAttribute('data-speed', configFrom.getAttribute('data-speed'));

      layer.setColor(hexCode ?? '#333333');

      return { layer: group, name: layer.getName() };
    },
    getLayerName: (layer: Element) => layer.querySelector('title')?.textContent ?? '',
    getObjectLayer,
    getSelectionSourceLayers: () => [...new Set(mockSelection.map((element) => getObjectLayer(element)?.elem))],
  };
});
jest.mock('@core/helpers/layer/deleteLayer', () => ({
  deleteLayerByName: (name: string, options: any) =>
    jest.requireActual('@core/app/svgedit/layer/layerManager').layerManager.removeLayerByName(name, options),
}));

import React from 'react';

import { act, render, screen } from '@testing-library/react';

import LayerColorBar from '@core/app/components/beambox/LayerColorBar';
import { applySwatch } from '@core/app/components/beambox/LayerColorBar/utils/applySwatch';
import { buildSwatches, getBarLayers, resolveTarget } from '@core/app/components/beambox/LayerColorBar/utils/barState';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { redo, undo } from '@core/app/svgedit/history/utils';
import { layerManager } from '@core/app/svgedit/layer/layerManager';

import { addCanvas, switchCanvas } from './canvasManager';

const NS = 'http://www.w3.org/2000/svg';
const BLACK = '#333333';
const BLUE = '#3168EB';
const RED = '#D71A29';

const makeLayer = (svgContent: Element, name: string, color: string, objects = 1, module = 15): SVGGElement => {
  const group = document.createElementNS(NS, 'g') as SVGGElement;
  const title = document.createElementNS(NS, 'title');

  title.textContent = name;
  group.append(title);
  group.setAttribute('data-color', color);
  group.setAttribute('data-module', String(module));
  group.setAttribute('data-speed', '20');

  for (let i = 0; i < objects; i += 1) group.append(document.createElementNS(NS, 'rect'));

  svgContent.appendChild(group);

  return group;
};

/** Front: "Cut" in blue with one object. Back: a new canvas, active. */
const setUp = (): { back: string; svgContent: SVGSVGElement } => {
  // After a move, the colour bar checks for symbol definitions before
  // deleting an empty layer. The workarea hosts those beside the SVG root.
  document.body.innerHTML = '<div id="svgcanvas"></div>';

  const svgRoot = document.createElementNS(NS, 'svg');
  const svgContent = document.createElementNS(NS, 'svg') as SVGSVGElement;

  svgRoot.id = 'svgroot';
  svgContent.id = 'svgcontent';
  svgRoot.appendChild(svgContent);
  document.getElementById('svgcanvas')!.appendChild(svgRoot);
  makeLayer(svgContent, 'Cut', BLUE);
  mockStack.length = 0;
  mockPointer = 0;
  mockSelection = [];
  layerManager.reset(svgContent, true);

  return { back: addCanvas()!, svgContent };
};

const pill = () => buildSwatches(getBarLayers(layerManager.getAllLayers()), layerManager.getCurrentLayerName()).pill;
const click = (color: string) =>
  applySwatch(
    color,
    resolveTarget(color, getBarLayers(layerManager.getAllLayers()), layerManager.getCurrentLayerName()),
  );
/** The layers of a canvas as the Layers list shows them: display name and colour */
const canvasLayers = (id: string) =>
  layerManager.getCanvasLayers(id).map((layer) => `${layer.getDisplayName()} ${layer.getColor()}`);

describe('the layer colour pill on a multi-canvas document', () => {
  test('a new canvas starts with one black 1 layer, and the pill shows black 1', () => {
    const { back } = setUp();

    expect(canvasLayers(back)).toEqual([`Layer 1 ${BLACK}`]);
    expect(pill().map(({ color, number }) => [color, number])).toEqual([[BLACK, 1]]);
  });

  test('the pill shows the active canvas only; a colour keeps its palette number on every canvas', () => {
    const { back } = setUp();

    expect(pill().map(({ color }) => color)).toEqual([BLACK]);

    switchCanvas('c0');
    expect(pill().map(({ color, number }) => [color, number])).toEqual([[BLUE, 2]]);

    switchCanvas(back);

    // the Move to list: blue is not in use on this canvas, even though Front has it
    const { palette } = buildSwatches(getBarLayers(layerManager.getAllLayers()), null);

    expect(palette.find(({ color }) => color === BLUE)).toMatchObject({
      layers: [],
      number: 2,
      target: { type: 'new' },
    });
  });

  test('a colour only another canvas has makes a new layer here, never touching the other canvas', () => {
    const { back } = setUp();

    click(BLUE);

    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    // a new layer is named like the "+" button's, on this canvas; Front's "Cut" is not taken over
    expect(canvasLayers(back)).toEqual([`Layer 1 ${BLACK}`, `Layer 2 ${BLUE}`]);
    expect(canvasLayers('c0')).toEqual([`Cut ${BLUE}`]);
    expect(layerManager.getCurrentLayerName()).toBe(`Layer 2@@${back}`);
  });

  test('moving the only layer of a canvas to a new colour keeps a layer on that canvas', () => {
    const { back, svgContent } = setUp();
    const starter = layerManager.getCurrentLayerElement()!;

    starter.setAttribute('data-speed', '42');
    starter.append(document.createElementNS(NS, 'circle'));
    mockSelection = [starter.querySelector('circle')!];

    click(RED);

    expect(canvasLayers(back)).toEqual([`Layer 2 ${RED}`]);
    // the new layer starts from the parameters of the layer the objects came from
    expect(layerManager.getCurrentLayerElement()!.getAttribute('data-speed')).toBe('42');
    expect(layerManager.getCurrentLayerElement()!.querySelector('circle')).not.toBeNull();
    expect(canvasLayers('c0')).toEqual([`Cut ${BLUE}`]);
    expect(pill().map(({ color }) => color)).toEqual([RED]);
    expect(svgContent.querySelectorAll('g.layer')).toHaveLength(2);

    // undo from the other canvas shows this one again with its layer back
    switchCanvas('c0');
    undo();
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(canvasLayers(back)).toEqual([`Layer 1 ${BLACK}`]);
    expect(pill().map(({ color }) => color)).toEqual([BLACK]);

    redo();
    expect(canvasLayers(back)).toEqual([`Layer 2 ${RED}`]);
  });

  test('a canvas whose layers are all printing or full colour still shows black 1', () => {
    const { back } = setUp();
    const starter = layerManager.getCurrentLayerElement()!;

    starter.setAttribute('data-fullcolor', '1');
    expect(pill().map(({ color, layers, target }) => [color, layers, target.type])).toEqual([[BLACK, [], 'new']]);

    click(BLACK);
    expect(canvasLayers(back)).toEqual([`Layer 1 ${BLACK}`, `Layer 2 ${BLACK}`]);
  });

  test('switching canvases changes the pill at once', () => {
    const { back } = setUp();

    render(React.createElement(LayerColorBar));

    const colors = () =>
      Array.from(document.querySelectorAll('#layer-color-bar [data-color]')).map((swatch) =>
        swatch.getAttribute('data-color'),
      );

    expect(colors()).toEqual([BLACK]);
    act(() => {
      switchCanvas('c0');
    });
    expect(colors()).toEqual([BLUE]);
    expect(screen.getByRole('button', { current: true })).toHaveAttribute('data-color', BLUE);
    act(() => {
      switchCanvas(back);
    });
    expect(colors()).toEqual([BLACK]);
  });
});
