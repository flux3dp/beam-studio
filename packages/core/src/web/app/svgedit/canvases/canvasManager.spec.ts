jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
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
const mockFinishPath = jest.fn();
const mockClearPath = jest.fn();
const mockClickSelect = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGCanvas: () => ({
    pathActions: { clear: mockClearPath, finishPath: mockFinishPath, hasDrawingPath: () => true },
  }),
  getSVGEditor: () => ({ clickSelect: mockClickSelect }),
}));

const mockRenameSymbolLayers = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({
  renameSymbolLayers: (...args: unknown[]) => mockRenameSymbolLayers(...args),
}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/text/textactions', () => ({ isEditing: false, toSelectMode: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/helpers/shortcuts', () => ({ isFocusingOnInputs: () => false, isInBaseScope: () => true }));
jest.mock('@core/app/components/dialogs/PrintAndCut/resumeConfigStore', () => ({
  useResumeConfigStore: { getState: () => ({ config: null }) },
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  cloneLayer: (name: string, { name: copyName, parentCmd, source }: any) => {
    const { layerManager } = jest.requireActual('@core/app/svgedit/layer/layerManager');
    const layer = layerManager.createLayer(copyName ?? `${name} copy`, { parentCmd });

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

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { InsertElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { redo, undo } from '@core/app/svgedit/history/utils';
import { layerManager } from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { useSymbolEditStore } from '@core/app/svgedit/symbolDef/editMode/store';
import { deleteLayerByName } from '@core/helpers/layer/deleteLayer';

import {
  addCanvas,
  addGeneratedCanvas,
  deleteCanvas,
  duplicateCanvas,
  duplicateWithEdits,
  hasCanvasContent,
  moveCanvas,
  renameCanvas,
  switchCanvas,
  switchPreviewCanvas,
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
/** What the Layers list shows: names are unique per canvas, keys (`layerNames`) in the document */
const displayNames = () => layerNames().map(toDisplayLayerName);
const BACK_ID = 'c-mock-uuid-v4';
const metadataText = () => document.querySelector('#svgcontent > metadata.beam-canvases')?.textContent ?? null;

describe('canvasManager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('keeps the active canvas fixed while its contents are set aside for a symbol edit', () => {
    setUpDocument(['Cut']);

    const back = addCanvas()!;

    switchCanvas('c0');
    useSymbolEditStore.setState({ info: { defId: 'test', library: false, name: 'Test' } });

    try {
      expect(switchCanvas(back)).toBe(false);
      expect(addCanvas()).toBeNull();
      expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    } finally {
      useSymbolEditStore.setState({ info: null });
    }

    expect(switchCanvas(back)).toBe(true);
  });

  test.each(['switch', 'add', 'delete', 'duplicate', 'move'])(
    '%s settles the pen on the source canvas before changing layers and preserves its undo step',
    (action) => {
      setUpDocument(['Cut']);

      const back = addCanvas()!;

      switchCanvas('c0');
      useCanvasStore.setState({ mouseMode: 'path' });

      const group = layerManager.getCurrentLayerElement()!;
      const drawing = group.appendChild(document.createElementNS(NS, 'path'));

      mockFinishPath.mockImplementationOnce(() => {
        expect(layerManager.getActiveCanvasId()).toBe('c0');
        expect(drawing.isConnected).toBe(true);
        undoManager.addCommandToHistory(new InsertElementCommand(drawing));
      });

      expect(switchCanvas('c0')).toBe(true);
      expect(switchCanvas('missing')).toBe(false);
      expect(mockFinishPath).not.toHaveBeenCalled();

      if (action === 'switch') switchCanvas(back);

      if (action === 'delete') deleteCanvas('c0');

      if (action === 'add') addCanvas();

      if (action === 'duplicate') duplicateCanvas('c0');

      if (action === 'move') moveLayersToCanvas(['Cut'], back);

      expect(mockFinishPath).toHaveBeenCalledTimes(1);
      expect(mockFinishPath).toHaveBeenCalledWith(false);
      expect(mockClearPath).not.toHaveBeenCalled();
      expect(layerManager.getActiveCanvasId()).not.toBe('c0');
      useCanvasStore.setState({ mouseMode: 'select' });

      if (action !== 'switch') undo();

      expect(drawing.isConnected).toBe(true);
      undo();
      expect(drawing.isConnected).toBe(false);
      expect(layerManager.getActiveCanvasId()).toBe('c0');
      redo();
      expect(drawing.parentNode).toBe(group);
    },
  );

  test('undo and redo across canvases cancel the provisional pen without replacing the queued command', () => {
    setUpDocument(['Cut']);

    const back = addCanvas()!;

    useCanvasStore.setState({ mouseMode: 'path' });
    undo();
    expect(mockClearPath).toHaveBeenCalledTimes(1);
    expect(layerManager.getActiveCanvasId()).toBe('c0');
    redo();
    expect(mockClearPath).toHaveBeenCalledTimes(2);
    expect(mockFinishPath).not.toHaveBeenCalled();
    expect(layerManager.getActiveCanvasId()).toBe(back);
    expect(mockStack).toHaveLength(1);
  });

  test('move layers exits node editing before the destination is shown', () => {
    setUpDocument(['Cut', 'Score']);

    const back = addCanvas()!;

    switchCanvas('c0');
    useCanvasStore.setState({ mouseMode: 'pathedit' });
    expect(moveLayersToCanvas(['Cut'], back)).toBe(true);
    expect(mockClickSelect).toHaveBeenCalledWith(false);
    expect(layerManager.getActiveCanvasId()).toBe(back);
  });

  test.each([true, false])('undo restores an inactive canvas after deselection (empty = %s)', (empty) => {
    const svg = setUpDocument(['Cut', 'Score']);
    const back = addCanvas()!;
    const backLayer = layerManager.getCurrentLayerElement()!;

    // A renamed Front keeps the registry. A default Front loses it in the same step as Back.
    if (empty) renameCanvas('c0', 'Front');
    else backLayer.append(document.createElementNS(NS, 'circle'));

    switchCanvas('c0');

    const selection = document.createElementNS(NS, 'g');
    const members = layerManager.getAllLayers().map((layer) => {
      const group = layer.getGroup();
      const rect = group.querySelector('rect')!;

      rect.setAttribute('data-group-ids', 'xg_front');
      selection.append(rect);

      return { group, rect };
    });

    selection.setAttribute('data-tempgroup', 'true');
    svg.append(selection);
    expect(deleteCanvas(back)).toBe(true);
    expect(layerManager.getActiveCanvasId()).toBe('c0');
    expect(selection.children).toHaveLength(2);
    expect(backLayer.isConnected).toBe(false);

    // The editor clears the temporary group before replaying any history command.
    members.forEach(({ group, rect }) => group.append(rect));
    selection.remove();
    for (let cycle = 0; cycle < 2; cycle += 1) {
      undo();
      expect(layerManager.getActiveCanvasId()).toBe('c0');
      expect(layerManager.getCanvasLayers(back)[0].getGroup()).toBe(backLayer);
      expect(hasCanvasContent(back)).toBe(!empty);
      expect(svg.querySelectorAll('[data-group-ids="xg_front"]')).toHaveLength(2);
      redo();
      expect(backLayer.isConnected).toBe(false);
      expect(metadataText() === null).toBe(!empty);
    }
  });

  test('a selection moved outside the layers counts only on its own canvas, and a lock prevents deletion', async () => {
    const svg = setUpDocument(['Cut', 'Score']);
    const back = addCanvas()!;

    switchCanvas('c0');

    const group = document.createElementNS(NS, 'g');

    group.setAttribute('data-tempgroup', 'true');
    group.append(...svg.querySelectorAll('rect'));
    svg.append(group);
    expect(hasCanvasContent('c0')).toBe(true);
    expect(hasCanvasContent(back)).toBe(false);

    const before = mockStack.length;

    await withCanvasLocked(() => {
      expect(deleteCanvas('c0')).toBe(false);
      expect(deleteCanvas(back)).toBe(false);
    });
    expect(mockStack).toHaveLength(before);
    expect(layerManager.getActiveCanvasId()).toBe('c0');
    expect(group.children).toHaveLength(2);
  });

  test('preview navigates without enabling edits, modifying artwork, or crossing an output lock', async () => {
    const svg = setUpDocument(['Cut']);
    const text = document.createElementNS(NS, 'text');

    text.setAttribute('style', 'letter-spacing: 12px; fill: red; pointer-events: all');
    svg.querySelector('g')!.appendChild(text);

    const next = addCanvas()!;
    const history = mockStack.length;

    expect(text.style.letterSpacing).toBe('12px');
    expect(text.style.fill).toBe('red');
    expect(text.style.pointerEvents).toBe('inherit');
    expect(switchPreviewCanvas('c0')).toBe(false);

    const source = svg.innerHTML;
    const { mode } = useCanvasStore.getState();

    useCanvasStore.setState({ mode: CanvasMode.PathPreview });
    try {
      expect(switchCanvas('c0')).toBe(false);
      expect(addCanvas()).toBeNull();
      expect(switchPreviewCanvas('missing')).toBe(false);
      await withCanvasLocked(() => {
        expect(switchPreviewCanvas('c0')).toBe(false);
        expect(layerManager.getActiveCanvasId()).toBe(next);
      });
      expect(switchPreviewCanvas('c0')).toBe(true);
      expect(layerNames()).toEqual(['Cut']);
      expect(switchPreviewCanvas(next)).toBe(true);
      expect(svg.innerHTML).toBe(source);
      expect(mockStack).toHaveLength(history);
    } finally {
      useCanvasStore.setState({ mode });
    }
  });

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
    // "Layer 1" again, as on a new document: its key carries the canvas ID, its display name is kept beside it
    expect(id).toBe(BACK_ID);
    expect(newGroup?.querySelector('title')?.textContent).toBe(`Layer 1@@${id}`);
    expect(newGroup?.getAttribute('data-layer-verbal-name')).toBe('Layer 1');
    expect(displayNames()).toEqual(['Layer 1']);
    expect(layerManager.getCurrentLayerName()).toBe(`Layer 1@@${id}`);
    expect(layerManager.getDocumentLayerNames()).toEqual(['Cut', 'Star', `Layer 1@@${id}`]);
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
    expect(displayNames()).toEqual(['Layer 1']);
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
    expect(displayNames()).toEqual(['Layer 1']);
    expect(mockStack).toHaveLength(historySize);
  });

  test('a new layer belongs to the active canvas; the first canvas stays untagged', () => {
    const svgContent = setUpDocument(['Cut']);
    const id = addCanvas()!;

    layerManager.createLayer('Back mark');
    expect(svgContent.querySelector('g[data-canvas-id] title:not(:empty)')).not.toBeNull();
    expect(layerManager.getCanvasDisplayNames(id)).toEqual(['Layer 1', 'Back mark']);

    switchCanvas('c0');
    layerManager.createLayer('Front mark');
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Cut', 'Front mark']);
    // by-name lookups are about the canvas being edited; the document still has the other one
    expect(layerManager.hasLayer('Back mark')).toBe(false);
    expect(layerManager.getLayerByName('Back mark')).toBeNull();
    expect(layerManager.getDocumentLayerByName(`Back mark@@${id}`)).not.toBeNull();
  });

  test('every canvas can have a layer of the same name; each name is free again per canvas', () => {
    const svgContent = setUpDocument(['Cut']);
    const id = addCanvas()!;

    const back = layerManager.createLayer('Cut')!;

    expect(back.getName()).toBe(`Cut@@${id}`);
    expect(layerManager.getCanvasDisplayNames(id)).toEqual(['Layer 1', 'Cut']);
    // a key lookup never takes a display name; asking for the name shown is explicit
    expect(layerManager.getLayerByName('Cut')).toBeNull();
    expect(layerManager.getLayerByDisplayName('Cut')).toBe(back);
    expect(layerManager.isLayerNameTaken('Cut')).toBe(true);
    expect(layerManager.isLayerNameTaken('Cut', 'c0')).toBe(true);
    expect(layerManager.isLayerNameTaken('Back', 'c0')).toBe(false);
    expect(layerManager.getCurrentLayerName()).toBe(`Cut@@${id}`);
    // a second "Cut" on the same canvas is numbered
    expect(layerManager.createLayer('Cut')!.getName()).toBe(`Cut 1@@${id}`);

    // renaming takes a display name and keeps the key on its canvas, in one undo step
    layerManager.setSelectedLayers([`Layer 1@@${id}`]);
    expect(layerManager.setCurrentLayerName('Back')).toBe(`Back@@${id}`);
    expect(svgContent.querySelector(`g[data-layer-verbal-name="Back"] title`)?.textContent).toBe(`Back@@${id}`);

    undo();
    layerManager.resync();
    expect(layerManager.getCanvasDisplayNames(id)).toEqual(['Layer 1', 'Cut', 'Cut 1']);
    expect(svgContent.querySelector('g[data-layer-verbal-name="Layer 1"]')).not.toBeNull();
  });

  test('a file from an older version gets its names in order: suffix, verbal name, one display name per canvas', () => {
    const svgContent = setUpDocument([]);
    const group = (title: string, canvasId?: string, verbalName?: string) => {
      const g = document.createElementNS(NS, 'g');
      const t = document.createElementNS(NS, 'title');

      t.textContent = title;
      g.appendChild(t);

      if (canvasId) g.setAttribute('data-canvas-id', canvasId);

      if (verbalName) g.setAttribute('data-layer-verbal-name', verbalName);

      svgContent.appendChild(g);

      return g;
    };

    svgContent.replaceChildren();
    group('Cut');
    // written before the two names: unique titles only
    group('Cut 1', BACK_ID);
    // renamed by a version that does not know the verbal name
    group(`Old@@${BACK_ID}`, BACK_ID, 'Older');
    // two of the same name on one canvas
    group('Engrave', BACK_ID);
    group('Engrave', BACK_ID);
    layerManager.reset(svgContent, true);

    expect(layerManager.getCanvasDisplayNames('c0')).toEqual(['Cut']);
    expect(layerManager.getCanvasDisplayNames(BACK_ID)).toEqual(['Cut 1', 'Old', 'Engrave', 'Engrave 1']);
    expect(Array.from(svgContent.querySelectorAll('g'), (g) => g.getAttribute('data-layer-verbal-name'))).toEqual([
      null,
      'Cut 1',
      'Old',
      'Engrave',
      'Engrave 1',
    ]);
    expect(layerManager.getDocumentLayerNames()).toEqual([
      'Cut',
      `Cut 1@@${BACK_ID}`,
      `Old@@${BACK_ID}`,
      `Engrave@@${BACK_ID}`,
      `Engrave 1@@${BACK_ID}`,
    ]);
  });

  test.each([true, false])('duplicate titles keep the first layer’s references (legacy = %s)', (legacy) => {
    const svg = setUpDocument(['Cut']);
    const back = addCanvas()!;
    const backKey = `Cut@@${back}`;

    layerManager.createLayer('Cut');
    switchCanvas('c0');

    const groups = ['Cut', backKey].map((key) => {
      const group = layerManager.getDocumentLayerByName(key)!.getGroup();
      const member = document.createElementNS(NS, 'path');
      const title = legacy ? 'Cut' : key;

      group.querySelector(':scope > title')!.textContent = title;
      svg.append(group.cloneNode(true));
      member.setAttribute('data-original-layer', title);
      group.appendChild(document.createElementNS(NS, 'g')).appendChild(member);

      return { group, member };
    });

    layerManager.reset(svg, true);
    layerManager.resync();
    expect(layerManager.getCanvasDisplayNames('c0')).toEqual(['Cut', 'Cut 1']);
    expect(layerManager.getCanvasDisplayNames(back)).toEqual(['Layer 1', 'Cut', 'Cut 1']);
    groups.forEach(({ group, member }) => {
      const key = member.getAttribute('data-original-layer')!;

      expect(layerManager.getDocumentLayerByName(key)?.getGroup()).toBe(group);
    });
  });

  test('loading keeps an untitled layer on its canvas, a suffix that is no key in the name, and grouped artwork on its layer', () => {
    const svgContent = setUpDocument([]);
    const group = (title: null | string, canvasId?: string) => {
      const g = document.createElementNS(NS, 'g');

      g.setAttribute('class', 'layer');

      if (title !== null) {
        const t = document.createElementNS(NS, 'title');

        t.textContent = title;
        g.appendChild(t);
      }

      if (canvasId) g.setAttribute('data-canvas-id', canvasId);

      svgContent.appendChild(g);

      return g;
    };

    svgContent.replaceChildren();
    group('Cut');
    group('Mark@@rough');

    const untitled = group(null, BACK_ID);
    const artwork = document.createElementNS(NS, 'rect');

    untitled.appendChild(artwork);

    // an older version's Back layer without its suffix, holding a group whose path came from it
    const backCut = group('Cut', BACK_ID);
    const member = document.createElementNS(NS, 'path');

    member.setAttribute('data-original-layer', 'Cut');
    backCut.appendChild(document.createElementNS(NS, 'g')).appendChild(member);
    layerManager.reset(svgContent, true);

    expect(layerManager.getCanvasDisplayNames('c0')).toEqual(['Cut', 'Mark@rough']);
    expect(layerManager.getCanvasDisplayNames(BACK_ID)).toEqual(['Layer 1', 'Cut']);
    // its artwork stays on Back, in its own layer, not adopted by a new layer on the first canvas
    expect(artwork.parentElement).toBe(untitled);
    expect(untitled.querySelector('title')?.textContent).toBe(`Layer 1@@${BACK_ID}`);
    expect(member.getAttribute('data-original-layer')).toBe(`Cut@@${BACK_ID}`);
  });

  test('a canvas the document does not have has no layers, and the selection never holds another canvas’s layer', () => {
    setUpDocument(['Cut']);

    expect(layerManager.getCanvasDisplayNames('c-elsewhere')).toEqual([]);
    expect(layerManager.isLayerNameTaken('Cut', 'c-elsewhere')).toBe(false);

    const back = addCanvas()!;

    layerManager.setSelectedLayers(['Cut', `Layer 1@@${back}`]);
    expect(layerManager.getSelectedLayers()).toEqual([`Layer 1@@${back}`]);
    layerManager.setSelectedLayers(['Cut']);
    expect(layerManager.getSelectedLayers()).toEqual([`Layer 1@@${back}`]);
  });

  test('a rename and its undo keep the layer selected and grouped artwork pointing at it', () => {
    setUpDocument(['Lower', 'Upper']);

    const member = document.createElementNS(NS, 'path');

    member.setAttribute('data-original-layer', 'Lower');
    layerManager.getLayerElementByName('Upper')!.appendChild(member);
    layerManager.setSelectedLayers(['Lower']);
    // as the Layers panel does: rename, then select the new key
    layerManager.setSelectedLayers([layerManager.setCurrentLayerName('Bottom')!]);
    expect(member.getAttribute('data-original-layer')).toBe('Bottom');

    undo();
    expect(layerNames()).toEqual(['Lower', 'Upper']);
    expect(layerManager.getCurrentLayerName()).toBe('Lower');
    expect(layerManager.getSelectedLayers()).toEqual(['Lower']);
    expect(member.getAttribute('data-original-layer')).toBe('Lower');

    redo();
    expect(layerManager.getCurrentLayerName()).toBe('Bottom');
    expect(member.getAttribute('data-original-layer')).toBe('Bottom');
  });

  test('undo and redo from another canvas keep the renamed layer selected by group', () => {
    setUpDocument(['Cut', 'Score']);

    const back = duplicateCanvas('c0')!;
    const original = layerManager.getLayerByDisplayName('Cut')!.getGroup();

    layerManager.setSelectedLayers([`Cut@@${back}`]);
    layerManager.setSelectedLayers([layerManager.setCurrentLayerName('Outline')!]);
    switchCanvas('c0');
    undo();
    expect(layerManager.getSelectedLayers()).toEqual([`Cut@@${back}`]);
    expect(layerManager.getCurrentLayerElement()).toBe(original);

    switchCanvas('c0');
    redo();
    expect(layerManager.getSelectedLayers()).toEqual([`Outline@@${back}`]);
    expect(layerManager.getCurrentLayerElement()).toBe(original);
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
    expect(layerManager.getCanvasDisplayNames(BACK_ID)).toContain('Back mark');
  });

  test('the first export of a newly created document stays on the added canvas', () => {
    const root = setUpDocument(['Cut']);

    // New documents use reset without identifying the layers until an export or a layer edit.
    layerManager.reset(root);
    layerManager.resync();

    const id = addCanvas()!;

    expect(id).toBe(BACK_ID);
    layerManager.identifyLayers();
    expect(layerManager.getActiveCanvasId()).toBe(id);

    layerManager.reset(root, true);
    expect(layerManager.getActiveCanvasId()).toBe('c0');
  });

  test('identifying the same document again stays on its canvas; another document starts as one canvas', () => {
    const svgContent = setUpDocument(['Cut']);
    const id = addCanvas()!;

    // a layer clone, merge or full-colour split identifies the layers of the open document again
    layerManager.identifyLayers();
    expect(useCanvasesStore.getState().activeCanvasId).toBe(id);
    expect(displayNames()).toEqual(['Layer 1']);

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
    // the IDs stay, so no layer is renamed by a reorder
    expect(layerManager.getCanvasLayers(back).map((layer) => layer.getName())).toEqual([`Layer 1@@${back}`]);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(displayNames()).toEqual(['Layer 1']);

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

  test.each(['canvas', 'layer'])('deleting a %s releases just its own symbols and restores them in order', (kind) => {
    setUpDocument(['Cut']);
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<svg id="svg_defs"><defs><symbol id="unique"/><symbol id="art" data-image-symbol="preview"/>' +
        '<symbol id="preview" data-origin-symbol="art"/><symbol id="end"/></defs></svg>',
    );
    layerManager.getCurrentLayerElement()!.insertAdjacentHTML('beforeend', '<use href="#art"/>');

    const back = addCanvas()!;
    const group = layerManager.getCurrentLayerElement()!;

    group.insertAdjacentHTML('beforeend', '<g><use href="#preview"/><use href="#unique"/></g>');

    if (kind === 'canvas') switchCanvas('c0');

    const unique = document.getElementById('unique')!;
    const defs = document.querySelector('defs')!;
    const before = defs.innerHTML;

    if (kind === 'canvas') expect(deleteCanvas(back)).toBe(true);
    else expect(deleteLayerByName(layerManager.getCurrentLayerName()!)).toBeTruthy();

    expect(group.isConnected).toBe(false);
    expect(unique.isConnected).toBe(false);
    expect(document.getElementById('art')).toBeTruthy();
    expect(document.getElementById('preview')).toBeTruthy();
    undo();
    expect(group.isConnected).toBe(true);
    expect(document.getElementById('unique')).toBe(unique);
    expect(defs.innerHTML).toBe(before);
    redo();
    expect(group.isConnected).toBe(false);
    expect(unique.isConnected).toBe(false);
    expect(document.getElementById('art')).toBeTruthy();
  });

  test('deleting the first canvas makes the next one own the untagged layers', () => {
    const svgContent = setUpDocument(['Cut']);
    const back = addCanvas()!;

    switchCanvas('c0');
    expect(deleteCanvas('c0')).toBe(true);
    expect(useCanvasesStore.getState().canvases).toEqual([{ id: back, name: 'Canvas 2' }]);
    expect(svgContent.querySelector('g[data-canvas-id]')).toBeNull();
    expect(layerNames()).toEqual([`Layer 1@@${back}`]);
    // a sole canvas that is not the implicit default keeps its record
    expect(JSON.parse(metadataText() ?? 'null')).toMatchObject({ canvases: [{ id: back, name: 'Canvas 2' }] });
  });

  test('duplicate copies every layer with its eye after the source and shows the copy; undo removes it', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);
    const member = document.createElementNS(NS, 'path');

    member.setAttribute('data-original-layer', 'Cut');
    layerManager.getLayerByName('Star')!.getGroup().appendChild(member);
    layerManager.getLayerByName('Star')!.getGroup().setAttribute('display', 'none');

    const copy = duplicateCanvas('c0')!;

    expect(useCanvasesStore.getState().canvases).toEqual([
      { id: 'c0', name: 'Canvas 1' },
      { id: copy, name: 'Canvas 1 copy' },
    ]);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(copy);
    // the same names as the source: names are unique per canvas
    expect(displayNames()).toEqual(['Cut', 'Star']);
    expect(layerNames()).toEqual([`Cut@@${copy}`, `Star@@${copy}`]);
    expect(layerManager.getLayerByDisplayName('Star')!.getGroup().getAttribute('display')).toBe('none');
    expect(svgContent.querySelectorAll('rect')).toHaveLength(4);
    // a copied group's path came from the copy's Cut, not the source canvas's
    expect(
      Array.from(svgContent.querySelectorAll('path[data-original-layer]'), (path) =>
        path.getAttribute('data-original-layer'),
      ),
    ).toEqual(['Cut', `Cut@@${copy}`]);

    undo();
    expect(useCanvasesStore.getState().canvases).toHaveLength(1);
    expect(svgContent.querySelectorAll('rect')).toHaveLength(2);
  });

  test('duplicating a canvas keeps each layer transform and origin through redo', () => {
    setUpDocument(['Cut', 'Star']);

    const cut = layerManager.getLayerByName('Cut')!.getGroup();

    cut.setAttribute('transform', 'translate(100,250) rotate(30)');
    cut.setAttribute('transform-origin', '1000 1000');
    duplicateCanvas('c0');

    const expectPlacement = () => {
      const copy = layerManager.getLayerByDisplayName('Cut')!.getGroup();

      expect(copy).not.toBe(cut);
      expect(copy).toHaveAttribute('transform', 'translate(100,250) rotate(30)');
      expect(copy).toHaveAttribute('transform-origin', '1000 1000');
      expect(layerManager.getLayerByDisplayName('Star')!.getGroup()).not.toHaveAttribute('transform');
    };

    expectPlacement();
    undo();
    expect(cut).toHaveAttribute('transform', 'translate(100,250) rotate(30)');
    redo();
    expectPlacement();
  });

  test('duplicate gives the copies of a cross-layer group a group of their own', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);

    ['Cut', 'Star'].forEach((layer) => {
      const member = document.createElementNS(NS, 'rect');

      member.setAttribute('data-group-ids', 'xg_source');
      layerManager.getLayerByName(layer)!.getGroup().appendChild(member);
    });

    const copy = duplicateCanvas('c0')!;
    const groupIds = (selector: string) =>
      Array.from(svgContent.querySelectorAll(`${selector} > [data-group-ids]`), (e) =>
        e.getAttribute('data-group-ids'),
      );
    const copyIds = groupIds(`g.layer[data-canvas-id="${copy}"]`);

    expect(groupIds('g.layer:not([data-canvas-id])')).toEqual(['xg_source', 'xg_source']);
    // still one group among the copies, but not the source's
    expect(copyIds).toHaveLength(2);
    expect(copyIds[0]).toBe(copyIds[1]);
    expect(copyIds[0]).not.toBe('xg_source');
  });

  test('move to canvas takes whole layers to the top of the destination and back with one undo', () => {
    const svgContent = setUpDocument(['Cut', 'Star']);
    const back = addCanvas()!;

    switchCanvas('c0');
    expect(moveLayersToCanvas(['Star'], back)).toBe(true);
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(displayNames()).toEqual(['Layer 1', 'Star']);
    expect(layerManager.getSelectedLayers()).toEqual([`Star@@${back}`]);
    expect(svgContent.querySelector('g:last-of-type title')?.textContent).toBe(`Star@@${back}`);
    expect(svgContent.querySelector('g:last-of-type')?.getAttribute('data-layer-verbal-name')).toBe('Star');

    undo();
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(layerNames()).toEqual(['Cut', 'Star']);
    expect(layerManager.getLayerElementByName('Star')?.hasAttribute('data-layer-verbal-name')).toBe(false);

    redo();
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Cut']);
  });

  test('a symbol moves only if every layer of its instance is included', () => {
    setUpDocument(['A', 'B', 'Keep']);

    const back = addCanvas()!;

    switchCanvas('c0');
    for (const name of ['A', 'B']) {
      const part = document.createElementNS(NS, 'g');

      part.setAttribute('data-symbol-instance', 'one');
      layerManager.getLayerElementByName(name)!.appendChild(part);
    }

    expect(moveLayersToCanvas(['A'], back)).toBe(false);
    expect(layerNames()).toEqual(['A', 'B', 'Keep']);
    expect(moveLayersToCanvas(['A', 'B'], back)).toBe(true);
  });

  test('moved layers keep grouped artwork pointing at them and are selected again after undo and redo', () => {
    setUpDocument(['A', 'B', 'Keep']);

    const back = addCanvas()!;

    layerManager.createLayer('A');
    layerManager.createLayer('B');
    switchCanvas('c0');

    // a group in B with a path that came from A
    const member = document.createElementNS(NS, 'path');

    member.setAttribute('data-original-layer', 'A');
    layerManager.getLayerElementByName('B')!.appendChild(document.createElementNS(NS, 'g')).appendChild(member);
    layerManager.setSelectedLayers(['A', 'B']);

    expect(moveLayersToCanvas(['A', 'B'], back)).toBe(true);
    expect(mockRenameSymbolLayers).toHaveBeenCalledWith(['A'], `A 1@@${back}`);
    expect(mockRenameSymbolLayers).toHaveBeenCalledWith(['B'], `B 1@@${back}`);
    expect(displayNames()).toEqual(['Layer 1', 'A', 'B', 'A 1', 'B 1']);
    expect(member.getAttribute('data-original-layer')).toBe(`A 1@@${back}`);
    expect(layerManager.getSelectedLayers()).toEqual([`A 1@@${back}`, `B 1@@${back}`]);

    undo();
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
    expect(member.getAttribute('data-original-layer')).toBe('A');
    expect(layerManager.getSelectedLayers()).toEqual(['A', 'B']);

    redo();
    expect(useCanvasesStore.getState().activeCanvasId).toBe(back);
    expect(layerManager.getSelectedLayers()).toEqual([`A 1@@${back}`, `B 1@@${back}`]);
  });

  test('a canvas that gives away all its layers keeps one empty layer', () => {
    setUpDocument(['Cut']);

    const back = addCanvas()!;

    switchCanvas('c0');
    expect(moveLayersToCanvas(['Cut'], back)).toBe(true);
    expect(layerManager.getCanvasLayers('c0').map((layer) => layer.getName())).toEqual(['Layer 1']);
    expect(displayNames()).toEqual(['Layer 1', 'Cut']);
  });

  test('a moved layer whose name the destination uses is numbered there', () => {
    setUpDocument(['Cut', 'Layer 1']);

    const back = addCanvas()!;

    switchCanvas('c0');
    expect(moveLayersToCanvas(['Layer 1'], back)).toBe(true);
    expect(displayNames()).toEqual(['Layer 1', 'Layer 1 1']);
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

  test('a locked canvas rejects layer moves without touching selection, history or the document', async () => {
    const svg = setUpDocument(['Cut']);
    const back = addCanvas()!;

    switchCanvas('c0');

    const original = svg.outerHTML;
    const steps = mockStack.length;

    mockClearSelection.mockClear();
    await withCanvasLocked(async () => {
      expect(moveLayersToCanvas(['Cut'], back)).toBe(false);
      expect(useCanvasesStore.getState().activeCanvasId).toBe('c0');
      expect(svg.outerHTML).toBe(original);
      expect(mockStack).toHaveLength(steps);
      expect(mockClearSelection).not.toHaveBeenCalled();
    });
    expect(moveLayersToCanvas(['Cut'], back)).toBe(true);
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
    expect(layerManager.getDocumentLayerNames()).toEqual(['Cut', `Layer 1@@${BACK_ID}`]);
    expect(reopened.querySelector('g[data-canvas-id]')?.getAttribute('data-layer-verbal-name')).toBe('Layer 1');
  });
});

describe('generated canvases', () => {
  it('aborts a failed edit without adding a canvas or an undo step', () => {
    const root = setUpDocument(['Source']);

    expect(duplicateWithEdits('c0', () => false)).toBeNull();
    expect(addGeneratedCanvas({ name: 'Layout', populate: () => false })).toBeNull();
    expect(root.querySelectorAll('rect')).toHaveLength(1);
    expect(layerManager.getActiveCanvasId()).toBe('c0');
    expect(metadataText()).toBeNull();
    expect(mockStack).toHaveLength(0);
  });
  it('keeps edited geometry only on the copy and redoes it in one step', () => {
    const root = setUpDocument(['Source']);
    const source = root.querySelector('rect')!;
    const id = duplicateWithEdits('c0', (_, copies) => {
      copies[0].querySelector('rect')!.setAttribute('width', '40');

      return true;
    });

    expect(id).toBeTruthy();
    expect(source.hasAttribute('width')).toBe(false);
    expect(root.querySelectorAll('rect[width="40"]')).toHaveLength(1);
    undo();
    expect(layerManager.getActiveCanvasId()).toBe('c0');
    expect(root.querySelectorAll('rect')).toHaveLength(1);
    redo();
    expect(layerManager.getActiveCanvasId()).toBe(id);
    expect(root.querySelectorAll('rect[width="40"]')).toHaveLength(1);
  });
});
