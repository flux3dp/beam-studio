const mockAddCommandToHistory = jest.fn();
const mockStash = jest.fn();
const mockRestore = jest.fn();
const mockGetUndoStackSize = jest.fn();
const mockUndo = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
  getUndoStackSize: () => mockGetUndoStackSize(),
  restore: (...args: any[]) => mockRestore(...args),
  stash: () => mockStash(),
  undo: () => mockUndo(),
}));

const mockSetHasUnsavedChanges = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getHasUnsavedChanges: () => false,
  setHasUnsavedChanges: (...args: any[]) => mockSetHasUnsavedChanges(...args),
}));

const mockCreateLayer = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: (...args: any[]) => mockCreateLayer(...args),
  getAllLayers: () =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).map((group) => ({ getGroup: () => group })),
  getCurrentLayerName: () => 'Cut',
  getLayerElementByName: (name: string) =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
      (group) => group.querySelector('title')?.textContent === name,
    ) ?? null,
  hasLayer: () => true,
  resync: jest.fn(),
  setCurrentLayer: jest.fn(),
}));

const mockMoveElements = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: any[]) => mockMoveElements(...args),
}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn(), ungroupAllTempGroup: jest.fn() }));
jest.mock('@core/app/svgedit/transform/transformlist', () => ({
  getTransformList: (elem: Element) => ({ elem, numberOfItems: elem.getAttribute('transform') ? 1 : 0 }),
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockUpdateLayerColor = jest.fn();

jest.mock(
  '@core/helpers/color/updateLayerColor',
  () =>
    (...args: any[]) =>
      mockUpdateLayerColor(...args),
);

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  MessageLevel: { INFO: 3, SUCCESS: 1 },
  openMessage: (...args: any[]) => mockOpenMessage(...args),
}));
jest.mock('@core/app/actions/progress-caller', () => ({
  openSteppingProgress: jest.fn(),
  popById: jest.fn(),
  update: jest.fn(),
}));
jest.mock('../fileSymbols', () => ({ getViewCenter: () => ({ x: 500, y: 600 }) }));

let mockIdCount = 0;
let mockFailNextId = false;
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: (...args: any[]) => mockPopUpError(...args) }));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        call: jest.fn(),
        getCurrentDrawing: () => ({
          copyElem: (elem: Element) => {
            const copy = elem.cloneNode(true) as Element;

            mockIdCount += 1;
            copy.id = `copy_${mockIdCount}`;

            return copy;
          },
        }),
        getNextId: () => {
          if (mockFailNextId) throw new Error('no id');

          mockIdCount += 1;

          return `next_${mockIdCount}`;
        },
      },
    }),
}));

import { isCapturePaused } from '@core/helpers/browserCopies/signals';

import { applySymbolEdit, cancelSymbolEdit, enterSymbolEditMode, isSymbolEditDirty } from './session';
import { isSymbolEditing, useSymbolEditStore } from './store';

const layerContentIds = (name: string): string[] =>
  Array.from(
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
      (group) => group.querySelector('title')?.textContent === name,
    )!.children,
  )
    .filter((child) => child.tagName !== 'title' && child.tagName !== 'filter')
    .map((child) => child.id);

/** the layer color filter is part of the layer, not its content: it never leaves the layer */
const hasLayerFilter = (): boolean => !!document.querySelector('#svgcontent > g.layer > filter');

describe('symbol edit session', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdCount = 0;
    mockFailNextId = false;
    mockStash.mockReturnValue({ pointer: 3, stack: ['main'] });
    mockGetUndoStackSize.mockReturnValue(0);
    mockUndo.mockReturnValue(false);
    window.svgedit.math = {
      transformListToTransform: (tlist: { elem: Element }) => {
        const [, x, y] = /translate\(([-\d.]+),([-\d.]+)\)/.exec(tlist.elem.getAttribute('transform')!)!;

        return { matrix: { e: Number(x), f: Number(y) } };
      },
    } as any;
    window.svgedit.transformlist = { removeElementFromListMap: jest.fn() } as any;
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol id="s1" data-symbol-def="def-a" data-symbol-name="Badge">
            <g data-symbol-layer="Cut"><rect id="d1" /></g>
          </symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer" data-color="#f00"><title>Cut</title>
            <filter id="filter#f00" />
            <rect id="other" />
            <g id="inst" data-symbol-instance="i1" data-symbol-ref="def-a" transform="translate(100,200)"><rect /></g>
          </g>
          <g class="layer"><title>Engrave</title><path id="path" /></g>
        </svg>
      </svg>
    `;
  });

  afterEach(() => {
    if (isSymbolEditing()) cancelSymbolEdit();
  });

  test('a layer renamed locally keeps the original symbol key through edit and apply', async () => {
    const instance = document.getElementById('inst') as unknown as SVGGElement;

    instance.setAttribute('data-symbol-slot', 'Cut');
    instance.closest('g.layer')!.querySelector('title')!.textContent = 'Cover';
    expect(enterSymbolEditMode('def-a', instance)).toBe(true);
    expect(layerContentIds('Cover')).toEqual(['copy_1']);
    expect(await applySymbolEdit()).toBe(true);
    expect(document.querySelector('#s1 > g')).toHaveAttribute('data-symbol-layer', 'Cut');
  });

  test('enter sets the canvas aside and lays the definition out at the instance base point', () => {
    const instance = document.getElementById('inst') as unknown as SVGGElement;

    expect(enterSymbolEditMode('def-a', instance)).toBe(true);
    expect(layerContentIds('Cut')).toEqual(['copy_1']);
    expect(layerContentIds('Engrave')).toEqual([]);
    expect(hasLayerFilter()).toBe(true);
    expect(mockMoveElements).toHaveBeenCalledWith(
      [100],
      [200],
      [expect.objectContaining({ id: 'copy_1' })],
      false,
      true,
    );
    expect(mockStash).toHaveBeenCalledTimes(1);
    expect(useSymbolEditStore.getState().info).toEqual({ defId: 'def-a', library: false, name: 'Badge' });
    expect(document.getElementById('symbol_base_point')).toBeNull(); // no #canvasBackground here
    expect(enterSymbolEditMode('def-a')).toBe(false);
  });

  test('enter without instance uses the view center; unknown definitions are ignored', () => {
    expect(enterSymbolEditMode('missing')).toBe(false);
    expect(enterSymbolEditMode('def-a')).toBe(true);
    expect(mockMoveElements).toHaveBeenCalledWith([500], [600], expect.any(Array), false, true);
  });

  test('cancel undoes the edit and puts everything back', () => {
    enterSymbolEditMode('def-a');
    expect(isCapturePaused()).toBe(true);

    const cut = document.querySelector('#svgcontent > g.layer')!;

    cut.setAttribute('data-color', '#0f0');
    expect(isSymbolEditDirty()).toBe(true);

    cancelSymbolEdit();

    expect(isCapturePaused()).toBe(false);
    expect(mockUndo).toHaveBeenCalled();
    expect(cut.getAttribute('data-color')).toBe('#f00');
    expect(mockUpdateLayerColor).toHaveBeenCalledWith(cut);
    expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
    expect(layerContentIds('Engrave')).toEqual(['path']);
    expect(mockRestore).toHaveBeenCalledWith({ pointer: 3, stack: ['main'] });
    expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(isSymbolEditing()).toBe(false);
  });

  test('a layer taken out of the document while editing goes back in its place with its content', () => {
    enterSymbolEditMode('def-a');

    const [cut, engrave] = Array.from(document.querySelectorAll('#svgcontent > g.layer'));

    // nothing in the app may do this while editing; whatever does must not cost the user the layer
    engrave.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
    engrave.remove();
    cut.remove();

    cancelSymbolEdit();

    expect(Array.from(document.querySelectorAll('#svgcontent > g.layer'))).toEqual([cut, engrave]);
    expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
    expect(layerContentIds('Engrave')).toEqual(['path']);
  });

  test('apply rewrites the definition and rebuilds the instances in one history step', async () => {
    enterSymbolEditMode('def-a');

    const cut = document.querySelector('#svgcontent > g.layer')!;
    const added = document.createElementNS('http://www.w3.org/2000/svg', 'circle');

    added.id = 'new';
    cut.appendChild(added);

    await expect(applySymbolEdit()).resolves.toBe(true);

    expect(isCapturePaused()).toBe(false);

    const defLayerGroups = document.querySelectorAll('#s1 > g');

    expect(defLayerGroups).toHaveLength(1);
    expect(Array.from(defLayerGroups[0].children).map((child) => child.id)).toEqual(['copy_1', 'new']);
    expect(hasLayerFilter()).toBe(true);
    expect(mockMoveElements).toHaveBeenLastCalledWith([-500, -500], [-600, -600], expect.any(Array), false, true);

    const instance = document.querySelector('#svgcontent [data-symbol-instance="i1"]')!;

    expect(instance.getAttribute('transform')).toBe('translate(100,200)');
    expect(instance.children).toHaveLength(2);
    expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
    expect(mockRestore).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory.mock.calls[0][0].getText()).toBe('Edit Symbol');
    expect(isSymbolEditing()).toBe(false);
  });

  test('apply refuses an empty symbol', async () => {
    enterSymbolEditMode('def-a');
    document.getElementById('copy_1')!.remove();

    await expect(applySymbolEdit()).resolves.toBe(false);
    expect(isSymbolEditing()).toBe(true);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
  });

  test('apply writes one definition layer group per filled layer and gives instances a part on each', async () => {
    enterSymbolEditMode('def-a');

    const engrave = document.querySelectorAll('#svgcontent > g.layer')[1];
    const added = document.createElementNS('http://www.w3.org/2000/svg', 'path');

    added.id = 'engraved';
    engrave.appendChild(added);

    await expect(applySymbolEdit()).resolves.toBe(true);

    const defLayerGroups = Array.from(document.querySelectorAll('#s1 > g'));

    expect(defLayerGroups.map((group) => group.getAttribute('data-symbol-layer'))).toEqual(['Cut', 'Engrave']);
    expect(Array.from(defLayerGroups[1].children).map((child) => child.id)).toEqual(['engraved']);

    const parts = Array.from(document.querySelectorAll('#svgcontent [data-symbol-instance="i1"]'));

    expect(parts).toHaveLength(2);
    expect(parts.map((part) => part.closest('g.layer')!.querySelector('title')!.textContent)).toEqual([
      'Cut',
      'Engrave',
    ]);
    parts.forEach((part) => expect(part.getAttribute('transform')).toBe('translate(100,200)'));
    // the parts share an innermost cross-layer group id
    expect(parts[0].getAttribute('data-group-ids')).toBeTruthy();
    expect(parts[1].getAttribute('data-group-ids')).toBe(parts[0].getAttribute('data-group-ids'));
    expect(layerContentIds('Engrave')).toEqual(['path', parts[1].id]);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  describe('a failing enter gives the canvas and the history back', () => {
    test('when the definition content cannot be laid out', () => {
      // the definition also uses a layer the canvas does not have: it is made for the edit
      document
        .getElementById('s1')!
        .insertAdjacentHTML('beforeend', '<g data-symbol-layer="Score"><rect id="d2" /></g>');
      mockCreateLayer.mockImplementation((name: string) => {
        const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

        layer.setAttribute('class', 'layer');
        layer.innerHTML = `<title>${name}</title>`;
        document.getElementById('svgcontent')!.appendChild(layer);

        return { getGroup: () => layer };
      });
      // the first layer is laid out, the second fails
      mockMoveElements
        .mockImplementationOnce(() => undefined)
        .mockImplementationOnce(() => {
          throw new Error('no transform list');
        });

      const onEnd = jest.fn();

      expect(enterSymbolEditMode('def-a', undefined, { onEnd })).toBe(false);

      expect(isSymbolEditing()).toBe(false);
      expect(useSymbolEditStore.getState().info).toBeNull();
      expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
      expect(layerContentIds('Engrave')).toEqual(['path']);
      expect(hasLayerFilter()).toBe(true);
      expect(document.querySelectorAll('#svgcontent > g.layer')).toHaveLength(2);
      expect(mockRestore).toHaveBeenCalledWith({ pointer: 3, stack: ['main'] });
      expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
      expect(mockPopUpError.mock.calls[0][0].message).toContain('no transform list');
      expect(onEnd).not.toHaveBeenCalled();
      // and the edit mode can be entered again
      expect(enterSymbolEditMode('def-a')).toBe(true);
    });
  });

  describe('the end hook of an apply', () => {
    test.each([
      ['returns nothing', undefined, true],
      ['returns true', true, true],
      ['returns false: what it had to do is not done', false, false],
    ])('%s', async (_, result, expected) => {
      enterSymbolEditMode('def-a', undefined, { onEnd: jest.fn().mockResolvedValue(result) });

      await expect(applySymbolEdit()).resolves.toBe(expected);
      // applied either way
      expect(isSymbolEditing()).toBe(false);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('a hook that throws counts as not done', async () => {
      enterSymbolEditMode('def-a', undefined, { onEnd: jest.fn().mockRejectedValue(new Error('boom')) });

      await expect(applySymbolEdit()).resolves.toBe(false);
    });
  });

  describe('a failing apply always gives the canvas back', () => {
    const defContent = () => Array.from(document.querySelectorAll('#s1 > g')).map((group) => group.innerHTML);

    test('when the content cannot be moved to definition coordinates', async () => {
      const onEnd = jest.fn();
      const before = defContent();

      enterSymbolEditMode('def-a', undefined, { onEnd });
      mockMoveElements.mockImplementationOnce(() => {
        throw new Error('bad bbox');
      });

      await expect(applySymbolEdit()).resolves.toBe(false);

      expect(isSymbolEditing()).toBe(false);
      expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
      expect(layerContentIds('Engrave')).toEqual(['path']);
      expect(hasLayerFilter()).toBe(true);
      expect(defContent()).toEqual(before);
      expect(mockRestore).toHaveBeenCalledWith({ pointer: 3, stack: ['main'] });
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockPopUpError.mock.calls[0][0].message).toContain('bad bbox');
      // a library edit tab stays open to show the error
      expect(onEnd).not.toHaveBeenCalled();
    });

    test('when the instances cannot be rebuilt, what was rewritten is undone', async () => {
      const onEnd = jest.fn();
      const before = defContent();

      enterSymbolEditMode('def-a', undefined, { onEnd });

      const engrave = document.querySelectorAll('#svgcontent > g.layer')[1];

      engrave.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      // the new part on Engrave needs an id
      mockFailNextId = true;

      await expect(applySymbolEdit()).resolves.toBe(false);

      expect(isSymbolEditing()).toBe(false);
      expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
      expect(layerContentIds('Engrave')).toEqual(['path']);
      expect(defContent()).toEqual(before);
      expect(document.querySelectorAll('[data-symbol-instance="i1"]')).toHaveLength(1);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockPopUpError.mock.calls[0][0].message).toContain('no id');
      expect(onEnd).not.toHaveBeenCalled();
    });

    test('cancel leaves even when undoing the edit throws', () => {
      enterSymbolEditMode('def-a');
      mockUndo.mockImplementationOnce(() => {
        throw new Error('broken command');
      });

      cancelSymbolEdit();

      expect(isSymbolEditing()).toBe(false);
      expect(layerContentIds('Cut')).toEqual(['other', 'inst']);
      expect(layerContentIds('Engrave')).toEqual(['path']);
      expect(mockRestore).toHaveBeenCalled();
    });
  });
});
