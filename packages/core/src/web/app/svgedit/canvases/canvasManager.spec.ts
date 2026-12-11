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

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));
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
jest.mock('@core/helpers/layer/layer-helper', () => ({
  cloneLayer: (name: string, { parentCmd, source }: any) => {
    const { layerManager } = jest.requireActual('@core/app/svgedit/layer/layerManager');
    const layer = layerManager.createLayer(`${name} copy`, { parentCmd });

    Array.from(source.children as HTMLCollection)
      .filter((child) => child.tagName !== 'title')
      .forEach((child) => layer.getGroup().appendChild(child.cloneNode(true)));

    return { cmd: null, elem: layer.getGroup(), name: layer.getName() };
  },
  createLayer: (name: string, { parentCmd }: any) => {
    const { layerManager } = jest.requireActual('@core/app/svgedit/layer/layerManager');
    const layer = layerManager.createLayer(name, { parentCmd });

    return { layer: layer.getGroup(), name: layer.getName() };
  },
}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { redo, undo } from '@core/app/svgedit/history/utils';
import { layerManager } from '@core/app/svgedit/layer/layerManager';

import {
  addCanvas,
  deleteCanvas,
  duplicateCanvas,
  hasCanvasContent,
  moveCanvas,
  renameCanvas,
  switchCanvas,
  withCanvasLocked,
} from './canvasManager';
import { getAppliedCanvasMask } from './mask';
import { moveLayersToCanvas } from './moveLayersToCanvas';

const NS = 'http://www.w3.org/2000/svg';

const setUpDocument = (layers: string[]): SVGSVGElement => {
  document.body.innerHTML = '';

  const svgRoot = document.createElementNS(NS, 'svg');
  const svgContent = document.createElementNS(NS, 'svg') as SVGSVGElement;

  svgRoot.id = 'svgroot';
  svgContent.id = 'svgcontent';
  svgRoot.appendChild(svgContent);
  document.body.appendChild(svgRoot);
  layers.forEach((name) => {
    const group = document.createElementNS(NS, 'g');
    const title = document.createElementNS(NS, 'title');
    const rect = document.createElementNS(NS, 'rect');

    title.textContent = name;
    group.append(title, rect);
    svgContent.appendChild(group);
  });
  mockStack.length = 0;
  mockPointer = 0;
  layerManager.reset(svgContent, true);

  return svgContent;
};

const layerNames = () => useLayerStore.getState().layers.map((layer) => layer.getName());
const metadataText = () => document.querySelector('#svgcontent > metadata.beam-canvases')?.textContent ?? null;

describe('canvasManager', () => {
  test('a legacy document is one canvas holding every layer, with no markup and no mask', () => {
    setUpDocument(['Cut', 'Star']);

    expect(useCanvasesStore.getState().canvases).toEqual([{ id: 'c0', name: 'Canvas 1' }]);
    expect(layerNames()).toEqual(['Cut', 'Star']);
    expect(layerManager.getDocumentLayerNames()).toEqual(['Cut', 'Star']);
    expect(metadataText()).toBeNull();
    expect(getAppliedCanvasMask()).toBe('');
  });

  test('add creates a tagged layer on a new active canvas, and one undo removes both', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);

    layerManager.setSelectedLayers(['Cut']);

    const id = addCanvas()!;
    const newGroup = svgContent.querySelector(`g[data-canvas-id="${id}"]`);

    expect(useCanvasesStore.getState()).toMatchObject({
      activeCanvasId: id,
      canvases: [
        { id: 'c0', name: 'Canvas 1' },
        { id, name: 'Canvas 2' },
      ],
    });
    expect(newGroup?.querySelector('title')?.textContent).toBe('Layer 1');
    expect(layerNames()).toEqual(['Layer 1']);
    expect(layerManager.getCurrentLayerName()).toBe('Layer 1');
    expect(layerManager.getDocumentLayerNames()).toEqual(['Cut', 'Star', 'Layer 1']);
    expect(JSON.parse(metadataText()!)).toEqual({
      canvases: [
        { id: 'c0', name: 'Canvas 1' },
        { id, name: 'Canvas 2' },
      ],
      version: 1,
    });
    expect(getAppliedCanvasMask()).toContain(`:not([data-canvas-id="${id}"])`);
    expect(mockStack).toHaveLength(1);

    undo();

    expect(useCanvasesStore.getState().canvases).toHaveLength(1);
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(layerNames()).toEqual(['Cut', 'Star']);
    expect(metadataText()).toBeNull();
    expect(svgContent.querySelector('g[data-canvas-id]')).toBeNull();
    expect(getAppliedCanvasMask()).toBe('');

    redo();

    expect(useCanvasesStore.getState().activeCanvasId).toBe(id);
    expect(layerNames()).toEqual(['Layer 1']);
  });

  test('switching shows the other stack, restores its working layer and never enters the history', () => {
    setUpDocument(['Cut', 'Star']);
    layerManager.setSelectedLayers(['Cut']);

    const id = addCanvas()!;
    const historySize = mockStack.length;

    expect(switchCanvas('c0')).toBe(true);
    expect(layerNames()).toEqual(['Cut', 'Star']);
    expect(layerManager.getCurrentLayerName()).toBe('Cut');
    expect(getAppliedCanvasMask()).toContain('g.layer[data-canvas-id]');
    expect(mockClearSelection).toHaveBeenCalled();

    expect(switchCanvas(id)).toBe(true);
    expect(layerNames()).toEqual(['Layer 1']);
    expect(mockStack).toHaveLength(historySize);
  });

  test('a new layer belongs to the active canvas; the first canvas stays untagged', () => {
    const svgContent = setUpDocument(['Cut']);
    const id = addCanvas()!;

    layerManager.createLayer('Back mark');
    expect(svgContent.querySelector('g[data-canvas-id] title:not(:empty)')).not.toBeNull();
    expect(layerManager.getCanvasLayers(id).map((layer) => layer.getName())).toEqual(['Layer 1', 'Back mark']);

    switchCanvas('c0');
    layerManager.createLayer('Front mark');
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Cut', 'Front mark']);
    expect(layerManager.hasLayer('Back mark')).toBe(true);
    expect(layerManager.getLayerByName('Back mark')).toBeNull();
  });

  test('undoing an edit made on another canvas shows that canvas first', () => {
    setUpDocument(['Cut']);

    const id = addCanvas()!;
    const { BatchCommand } = jest.requireActual('@core/app/svgedit/history/history');
    const edit = new BatchCommand('Edit on Back');

    layerManager.createLayer('Back mark', { parentCmd: edit });
    jest.requireMock('@core/app/svgedit/history/undoManager').addCommandToHistory(edit);
    switchCanvas('c0');

    undo();

    expect(useCanvasesStore.getState().activeCanvasId).toBe(id);
    expect(layerManager.hasLayer('Back mark')).toBe(false);
  });

  test('undo never shows another canvas behind an output that holds the active one', async () => {
    setUpDocument(['Cut']);
    addCanvas();

    const { BatchCommand } = jest.requireActual('@core/app/svgedit/history/history');
    const edit = new BatchCommand('Edit on Back');

    layerManager.createLayer('Back mark', { parentCmd: edit });
    jest.requireMock('@core/app/svgedit/history/undoManager').addCommandToHistory(edit);
    switchCanvas('c0');

    await withCanvasLocked(async () => {
      undo();
    });

    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(layerManager.hasLayer('Back mark')).toBe(true);
  });

  test('identifying the same document again stays on its canvas; another document starts as one canvas', () => {
    const svgContent = setUpDocument(['Cut']);
    const id = addCanvas()!;

    // a layer clone, merge or full-colour split identifies the layers of the open document again
    layerManager.identifyLayers();
    expect(useCanvasesStore.getState().activeCanvasId).toBe(id);
    expect(layerNames()).toEqual(['Layer 1']);

    // New document: the same root is emptied and repointed
    svgContent.replaceChildren();
    layerManager.reset(svgContent);
    expect(useCanvasesStore.getState().canvases).toEqual([{ id: 'c0', name: 'Canvas 1' }]);
    expect(getAppliedCanvasMask()).toBe('');
  });

  test('rename keeps the spelling, refuses empty or taken names, and undoes in one step', () => {
    setUpDocument(['Cut']);

    const id = addCanvas()!;

    expect(renameCanvas(id, '  ')).toBe('empty');
    expect(renameCanvas(id, 'Canvas 1')).toBe('taken');
    expect(renameCanvas(id, '  Back & “sides”  ')).toBe('ok');
    expect(useCanvasesStore.getState().canvases[1]).toEqual({ id, name: 'Back & “sides”' });

    undo();

    expect(useCanvasesStore.getState().canvases[1]).toEqual({ id, name: 'Canvas 2' });
  });

  test('moving Back first re-encodes ownership without moving any artwork, and undo restores the tags', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);
    const back = addCanvas()!;
    const order = () => Array.from(svgContent.querySelectorAll('g')).map((g) => g.querySelector('title')?.textContent);
    const tags = () => Array.from(svgContent.querySelectorAll('g')).map((g) => g.getAttribute('data-canvas-id'));
    const domOrder = order();

    expect(moveCanvas(back, 0)).toBe(true);
    expect(useCanvasesStore.getState().canvases.map(({ id }) => id)).toEqual([back, 'c0']);
    expect(order()).toEqual(domOrder);
    expect(tags()).toEqual(['c0', 'c0', null]);
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Cut', 'Star']);
    expect(layerManager.getCanvasLayers(back).map((layer) => layer.getName())).toEqual(['Layer 1']);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(layerNames()).toEqual(['Layer 1']);

    undo();
    expect(useCanvasesStore.getState().canvases.map(({ id }) => id)).toEqual(['c0', back]);
    expect(tags()).toEqual([null, null, back]);

    redo();
    expect(tags()).toEqual(['c0', 'c0', null]);
  });

  test('deleting the active canvas shows its neighbour; one undo brings back its name, place and layers', () => {
    const svgContent = setUpDocument(['Cut']);
    const back = addCanvas()!;

    renameCanvas(back, 'Back');
    expect(hasCanvasContent(back)).toBe(false);
    layerManager.getCanvasLayers(back)[0].getGroup().appendChild(document.createElementNS(NS, 'circle'));
    expect(hasCanvasContent(back)).toBe(true);

    expect(deleteCanvas(back)).toBe(true);
    expect(useCanvasesStore.getState().canvases).toEqual([{ id: 'c0', name: 'Canvas 1' }]);
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(metadataText()).toBeNull();
    expect(svgContent.querySelector('circle')).toBeNull();
    expect(deleteCanvas('c0')).toBe(false);

    undo();
    expect(useCanvasesStore.getState().canvases).toEqual([
      { id: 'c0', name: 'Canvas 1' },
      { id: back, name: 'Back' },
    ]);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(svgContent.querySelector('circle')).not.toBeNull();
  });

  test('deleting the first canvas makes the next one own the untagged layers', () => {
    const svgContent = setUpDocument(['Cut']);
    const back = addCanvas()!;

    switchCanvas('c0');
    expect(deleteCanvas('c0')).toBe(true);
    expect(useCanvasesStore.getState().canvases).toEqual([{ id: back, name: 'Canvas 2' }]);
    expect(svgContent.querySelector('g[data-canvas-id]')).toBeNull();
    expect(layerNames()).toEqual(['Layer 1']);
    // a sole canvas that is not the implicit default keeps its record
    expect(JSON.parse(metadataText()!).canvases).toEqual([{ id: back, name: 'Canvas 2' }]);
  });

  test('duplicate copies every layer with its eye after the source and shows the copy; undo removes it', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);

    layerManager.getLayerByName('Star')!.getGroup().setAttribute('display', 'none');

    const copy = duplicateCanvas('c0')!;

    expect(useCanvasesStore.getState().canvases).toEqual([
      { id: 'c0', name: 'Canvas 1' },
      { id: copy, name: 'Canvas 1 copy' },
    ]);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(copy);
    expect(layerNames()).toEqual(['Cut copy', 'Star copy']);
    expect(layerManager.getLayerByName('Star copy')!.getGroup().getAttribute('display')).toBe('none');
    expect(svgContent.querySelectorAll('rect')).toHaveLength(4);

    undo();
    expect(useCanvasesStore.getState().canvases).toHaveLength(1);
    expect(svgContent.querySelectorAll('rect')).toHaveLength(2);
  });

  test('move to canvas takes whole layers to the top of the destination and back with one undo', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);
    const back = addCanvas()!;

    switchCanvas('c0');
    expect(moveLayersToCanvas(['Star'], back)).toBe(true);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(layerNames()).toEqual(['Layer 1', 'Star']);
    expect(layerManager.getSelectedLayers()).toEqual(['Star']);
    expect(svgContent.querySelector('g:last-of-type title')?.textContent).toBe('Star');

    undo();
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(layerNames()).toEqual(['Cut', 'Star']);

    redo();
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Cut']);
  });

  test('a canvas that gives away all its layers keeps one empty layer', () => {
    setUpDocument(['Cut']);

    const back = addCanvas()!;

    switchCanvas('c0');
    expect(moveLayersToCanvas(['Cut'], back)).toBe(true);
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Layer 2']);
    expect(layerNames()).toEqual(['Layer 1', 'Cut']);
  });

  test('an output in progress keeps the active canvas', async () => {
    setUpDocument(['Cut']);

    const id = addCanvas()!;

    await withCanvasLocked(async () => {
      expect(switchCanvas('c0')).toBe(false);
    });
    expect(useCanvasesStore.getState().activeCanvasId).toBe(id);
    expect(switchCanvas('c0')).toBe(true);
  });

  test('a saved multi-canvas scene reopens with every canvas and the first one active', () => {
    const svgContent = setUpDocument(['Cut']);

    addCanvas();
    renameCanvas(useCanvasesStore.getState().activeCanvasId, 'Back');

    const saved = svgContent.outerHTML;
    const reopened = new DOMParser().parseFromString(saved, 'image/svg+xml')
      .documentElement as unknown as SVGSVGElement;

    document.getElementById('svgroot')!.replaceChild(document.adoptNode(reopened), svgContent);
    layerManager.reset(reopened, true);

    expect(useCanvasesStore.getState().canvases.map(({ name }) => name)).toEqual(['Canvas 1', 'Back']);
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(layerNames()).toEqual(['Cut']);
    expect(layerManager.getDocumentLayerNames()).toEqual(['Cut', 'Layer 1']);
  });
});
