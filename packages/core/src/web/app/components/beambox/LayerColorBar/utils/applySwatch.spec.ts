const mockPopUp = jest.fn();
const mockGetSymbolDefsOnLayers = jest.fn((): Element[] => []);

jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({
  getSymbolDefsOnLayers: () => mockGetSymbolDefsOnLayers(),
}));

const mockIsSymbolEditing = jest.fn(() => false);

jest.mock('@core/app/svgedit/symbolDef/editMode/store', () => ({ isSymbolEditing: () => mockIsSymbolEditing() }));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { WARNING: 'warning' },
}));

const mockKeepFocusDuring = jest.fn((action: () => void) => action());

jest.mock('@core/app/stores/selectedElementStore', () => ({
  keepFocusDuring: (action: () => void) => mockKeepFocusDuring(action),
}));

class FakeBatchCommand {
  subCommands: unknown[] = [];

  constructor(public text: string) {}

  addSubCommand = (command: unknown) => this.subCommands.push(command);
  isEmpty = () => this.subCommands.length === 0;
}

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: function BatchCommand(text: string) {
    return new FakeBatchCommand(text);
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const NS = 'http://www.w3.org/2000/svg';
/** the document: its layers are the `g.layer` children, named by their <title> */
const svgContent = document.createElementNS(NS, 'svg');
const findLayer = (name: string): null | SVGGElement =>
  [...svgContent.querySelectorAll<SVGGElement>('g.layer')].find(
    (layer) => layer.querySelector('title')?.textContent === name,
  ) ?? null;
const mockFindLayer = (name: string) => findLayer(name);
const mockLayerCount = jest.fn(() => svgContent.querySelectorAll('g.layer').length);
const mockGetCurrentLayerElement = jest.fn<null | SVGGElement, []>();
const mockSetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerElement: () => mockGetCurrentLayerElement(),
  getLayerElementByName: (name: string) => mockFindLayer(name),
  getNumLayers: () => mockLayerCount(),
  // one canvas: a display name is taken when a layer has that title
  isLayerNameTaken: (name: string) => Boolean(mockFindLayer(name)),
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

let mockSelection: Array<SVGElement | undefined> = [];
const mockGetSelectedElements = jest.fn((_ungroup?: boolean) => mockSelection);
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (ungroup?: boolean) => mockGetSelectedElements(ungroup),
  multiSelect: (...args: unknown[]) => mockMultiSelect(...args),
}));

// the central mock is a stub; this reads the same attributes the real getData does
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (group: Element, key: string) => {
    if (key === 'fullcolor') return group.getAttribute('data-fullcolor') === '1';

    // LayerModule.LASER_UNIVERSAL
    return Number(group.getAttribute('data-module') || 15);
  },
}));

/** Stands in for the real helpers: a layer is created, and a command recorded where the real one records it */
const mockCreateLayer = jest.fn(
  (name: string, { hexCode, parentCmd }: { hexCode?: string; parentCmd?: FakeBatchCommand }) => {
    const layer = mockMakeLayer(name, hexCode ?? '#333333');

    parentCmd?.addSubCommand({ created: name });

    return { layer, name };
  },
);

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (...args: [string, never]) => mockCreateLayer(...args),
  getLayerName: (layer: Element) => layer.querySelector('title')?.textContent ?? '',
  getObjectLayer: (element: Element) => {
    const layer = element.closest('g.layer');

    return layer ? { elem: layer, title: layer.querySelector('title')?.textContent } : null;
  },
  // the layers of the selection, read without ungrouping
  getSelectionSourceLayers: () => [
    ...new Set(mockSelection.map((element) => element?.closest('g.layer')).filter(Boolean)),
  ],
}));

const mockDeleteLayerByName = jest.fn((name: string, { parentCmd }: { parentCmd?: FakeBatchCommand }) => {
  findLayer(name)?.remove();
  parentCmd?.addSubCommand({ deleted: name });

  return { deleted: name };
});

jest.mock('@core/helpers/layer/deleteLayer', () => ({
  deleteLayerByName: (...args: [string, never]) => mockDeleteLayerByName(...args),
}));

const mockMoveElementsToLayer = jest.fn((name: string, elements: SVGElement[]) => {
  findLayer(name)!.append(...elements);

  return { isEmpty: () => elements.length === 0, moved: name };
});

const mockMoveWithSymbols = jest.fn();

jest.mock('@core/helpers/layer/moveToLayer', () => ({
  __esModule: true,
  default: (...args: [string, SVGElement[]]) => mockMoveElementsToLayer(...args),
  moveWithSymbols: (...args: unknown[]) => mockMoveWithSymbols(...args),
}));

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

import { applySwatch, LAYER_UNAVAILABLE_MESSAGE_KEY } from './applySwatch';

function mockMakeLayer(name: string, color: string, module: number = LayerModule.LASER_UNIVERSAL): SVGGElement {
  const layer = document.createElementNS(NS, 'g');
  const title = document.createElementNS(NS, 'title');

  title.textContent = name;
  layer.setAttribute('class', 'layer');
  layer.setAttribute('data-color', color);
  layer.setAttribute('data-module', String(module));
  layer.append(title);
  svgContent.append(layer);

  return layer;
}

const addShape = (layer: SVGGElement): SVGRectElement => {
  const shape = document.createElementNS(NS, 'rect');

  layer.append(shape);

  return shape;
};
const layerNames = () => [...svgContent.querySelectorAll('g.layer title')].map((title) => title.textContent);
const lastBatch = () => mockAddCommandToHistory.mock.calls.at(-1)![0] as FakeBatchCommand;

describe('applySwatch', () => {
  let layer1: SVGGElement;

  beforeEach(() => {
    jest.clearAllMocks();
    svgContent.replaceChildren();
    mockSelection = [];
    layer1 = mockMakeLayer('Layer 1', '#333333');
    mockGetCurrentLayerElement.mockReturnValue(layer1);
  });

  describe('with nothing selected', () => {
    test('a colour no layer has: a new layer of it, with the current layer’s parameters, becomes current', () => {
      applySwatch('#B53031', { type: 'new' });

      expect(mockCreateLayer).toHaveBeenCalledTimes(1);
      // no parentCmd: createLayer records its own single step
      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', {
        configFrom: layer1,
        hexCode: '#B53031',
        initConfig: true,
      });
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 2']);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockDeleteLayerByName).not.toHaveBeenCalled();
    });

    test('the current layer is a printing layer: the new laser layer starts from the defaults', () => {
      const print = mockMakeLayer('Print', '#333333', LayerModule.PRINTER);

      mockGetCurrentLayerElement.mockReturnValue(print);
      applySwatch('#B53031', { type: 'new' });

      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', {
        configFrom: undefined,
        hexCode: '#B53031',
        initConfig: true,
      });
    });

    test('the new layer takes the first free "Layer N" name', () => {
      mockMakeLayer('Layer 2', '#215CB6');
      mockMakeLayer('Layer 4', '#3C9D6A');
      applySwatch('#AA8D27', { type: 'new' });

      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 3', expect.anything());
    });

    test('a colour a layer has: that layer becomes the current one and nothing is recorded', () => {
      mockMakeLayer('Cut', '#B53031');
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockMoveElementsToLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('a locked or hidden layer can still become the current one', () => {
      applySwatch('#B53031', { name: 'Locked', type: 'blocked' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Locked']);
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    test('an emptied selection (only holes in the list) counts as nothing selected', () => {
      mockSelection = [undefined, undefined];
      mockMakeLayer('Cut', '#B53031');
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockMoveElementsToLayer).not.toHaveBeenCalled();
    });

    test('an empty layer is never deleted when nothing moves', () => {
      mockMakeLayer('Cut', '#B53031');
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(layerNames()).toEqual(['Layer 1', 'Cut']);
    });
  });

  describe('with objects selected', () => {
    test('a symbol definition keeps its source layer even without any placed instances', () => {
      const cut = mockMakeLayer('Cut', '#B53031');
      const rect = addShape(layer1);

      mockGetSymbolDefsOnLayers.mockReturnValueOnce([document.createElementNS(NS, 'symbol')]);
      mockSelection = [rect];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });
      expect(rect.parentNode).toBe(cut);
      expect(mockDeleteLayerByName).not.toHaveBeenCalled();
      expect(layerNames()).toEqual(['Layer 1', 'Cut']);
    });

    test('during a symbol edit, a layer emptied by the move still belongs to the document', () => {
      const cut = mockMakeLayer('Cut', '#B53031');
      const rect = addShape(layer1);

      mockIsSymbolEditing.mockReturnValueOnce(true);
      mockSelection = [rect];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });
      expect(rect.parentNode).toBe(cut);
      expect(mockDeleteLayerByName).not.toHaveBeenCalled();
      expect(layerNames()).toEqual(['Layer 1', 'Cut']);
    });

    test('a symbol follows the same move confirmation as the Layers panel', async () => {
      const instance = document.createElementNS(NS, 'g');

      instance.setAttribute('data-symbol-instance', 'one');
      layer1.append(instance);
      mockSelection = [instance];
      mockMoveWithSymbols.mockResolvedValue(null);
      applySwatch('#B53031', { type: 'new' });
      await Promise.resolve();
      expect(mockMoveWithSymbols).toHaveBeenCalledTimes(1);
      expect(mockMoveElementsToLayer).not.toHaveBeenCalled();
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('a colour a layer has: the selection moves there as one undo step, kept selected, focus kept', () => {
      const cut = mockMakeLayer('Cut', '#B53031');
      const rect = addShape(layer1);
      const circle = addShape(layer1);

      addShape(layer1);
      mockSelection = [rect, circle];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockKeepFocusDuring).toHaveBeenCalledTimes(1);
      // the multi-selection is ungrouped first, so the elements are back on their own layers
      expect(mockGetSelectedElements).toHaveBeenCalledWith(true);
      expect(mockMoveElementsToLayer).toHaveBeenCalledWith('Cut', [rect, circle]);
      expect([...cut.querySelectorAll('rect')]).toEqual([rect, circle]);
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(lastBatch().text).toBe('Move Elements to Layer');
      expect(lastBatch().subCommands).toEqual([{ isEmpty: expect.any(Function), moved: 'Cut' }]);
      // Layer 1 still has a shape: it stays
      expect(mockDeleteLayerByName).not.toHaveBeenCalled();
      expect(layerNames()).toEqual(['Layer 1', 'Cut']);
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockMultiSelect).toHaveBeenCalledWith([rect, circle]);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('the layer the move empties is deleted in the same undo step', () => {
      mockMakeLayer('Cut', '#B53031');
      mockSelection = [addShape(layer1)];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(lastBatch().subCommands).toEqual([
        { isEmpty: expect.any(Function), moved: 'Cut' },
        { deleted: 'Layer 1' },
      ]);
      expect(mockDeleteLayerByName).toHaveBeenCalledWith('Layer 1', { parentCmd: lastBatch() });
      expect(layerNames()).toEqual(['Cut']);
      // the current layer was the deleted one: the destination takes over
      expect(mockSetSelectedLayers).toHaveBeenLastCalledWith(['Cut']);
    });

    test('a selection from several layers: every layer it empties goes, the others stay, in one step', () => {
      const cut = mockMakeLayer('Cut', '#B53031');
      const engrave = mockMakeLayer('Engrave', '#215CB6');
      const keep = mockMakeLayer('Keep', '#3C9D6A');
      const target = mockMakeLayer('Target', '#AA8D27');

      mockSelection = [addShape(cut), addShape(engrave), addShape(keep)];
      addShape(keep);
      applySwatch('#AA8D27', { name: 'Target', type: 'layer' });

      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(lastBatch().subCommands.slice(1)).toEqual([{ deleted: 'Cut' }, { deleted: 'Engrave' }]);
      expect(layerNames()).toEqual(['Layer 1', 'Keep', 'Target']);
      expect(target.querySelectorAll('rect')).toHaveLength(3);
    });

    test('a layer that was empty before the move is not touched', () => {
      mockMakeLayer('Empty', '#215CB6');
      mockMakeLayer('Cut', '#B53031');
      mockSelection = [addShape(layer1)];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockDeleteLayerByName).toHaveBeenCalledTimes(1);
      expect(layerNames()).toEqual(['Empty', 'Cut']);
    });

    test('a layer left with only its title and filters counts as empty', () => {
      mockMakeLayer('Cut', '#B53031');
      layer1.append(document.createElementNS(NS, 'filter'));
      mockSelection = [addShape(layer1)];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(layerNames()).toEqual(['Cut']);
    });

    test('the last remaining layer is never deleted', () => {
      mockMakeLayer('Cut', '#B53031');
      mockSelection = [addShape(layer1)];
      // as if the document were down to one layer when the move is done
      mockLayerCount.mockReturnValue(1);
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockDeleteLayerByName).not.toHaveBeenCalled();
      expect(lastBatch().subCommands).toHaveLength(1);
      mockLayerCount.mockImplementation(() => svgContent.querySelectorAll('g.layer').length);
    });

    test('part of the selection is on the target already: the rest moves, the target stays', () => {
      const cut = mockMakeLayer('Cut', '#B53031');
      const onTarget = addShape(cut);
      const elsewhere = addShape(layer1);

      mockSelection = [onTarget, elsewhere];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockMoveElementsToLayer).toHaveBeenCalledWith('Cut', [onTarget, elsewhere]);
      expect(layerNames()).toEqual(['Cut']);
    });

    test('everything is on that layer already: it only becomes the current layer, nothing to undo', () => {
      const cut = mockMakeLayer('Cut', '#B53031');

      mockSelection = [addShape(cut), addShape(cut)];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockMoveElementsToLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(layerNames()).toEqual(['Layer 1', 'Cut']);
    });

    test('a colour no layer has: create, move and delete the emptied layer as one undo step', () => {
      const rect = addShape(layer1);
      const circle = addShape(layer1);

      mockSelection = [rect, circle];
      applySwatch('#B53031', { type: 'new' });

      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

      const batch = lastBatch();

      expect(batch.text).toBe('Move Elements to New Layer');
      // the layer is created inside the batch, with the parameters of the layer the objects came from
      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', {
        configFrom: layer1,
        hexCode: '#B53031',
        initConfig: true,
        parentCmd: batch,
      });
      expect(mockMoveElementsToLayer).toHaveBeenCalledWith('Layer 2', [rect, circle]);
      expect(batch.subCommands).toEqual([
        { created: 'Layer 2' },
        { isEmpty: expect.any(Function), moved: 'Layer 2' },
        { deleted: 'Layer 1' },
      ]);
      expect(layerNames()).toEqual(['Layer 2']);
      expect(mockSetSelectedLayers).toHaveBeenLastCalledWith(['Layer 2']);
      // the selection survives, on the new layer
      expect(mockMultiSelect).toHaveBeenCalledWith([rect, circle]);
      expect(mockKeepFocusDuring).toHaveBeenCalledTimes(1);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test.each([
      ['the current layer when the objects came from it', 'Cut', 'Cut'],
      ['the top-most source layer otherwise', 'Print', 'Engrave'],
    ])('a new layer for a selection from several layers starts from %s', (_, current, expected) => {
      const cut = mockMakeLayer('Cut', '#B53031');
      const engrave = mockMakeLayer('Engrave', '#215CB6');
      const print = mockMakeLayer('Print', '#333333', LayerModule.PRINTER);
      const source = findLayer(expected);

      // in selection order, Cut comes last; in layer order, Engrave is on top
      mockSelection = [addShape(layer1), addShape(engrave), addShape(cut)];
      // a printing layer in the selection is never the source of a laser layer's parameters
      mockSelection.push(addShape(print));
      mockGetCurrentLayerElement.mockReturnValue(findLayer(current));
      applySwatch('#3C9D6A', { type: 'new' });
      mockPopUp.mock.calls[0][0].onConfirm();

      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', expect.objectContaining({ configFrom: source }));
    });

    test('the elements are read before the layer is created, because creating a layer clears the selection', () => {
      const rect = addShape(layer1);

      mockSelection = [rect];
      mockCreateLayer.mockImplementationOnce((name: string, { hexCode, parentCmd }) => {
        mockSelection = [];
        parentCmd?.addSubCommand({ created: name });

        return { layer: mockMakeLayer(name, hexCode!), name };
      });
      applySwatch('#B53031', { type: 'new' });

      expect(mockMoveElementsToLayer).toHaveBeenCalledWith('Layer 2', [rect]);
    });

    test('a locked or hidden layer: nothing moves and a warning names the layer', () => {
      mockSelection = [addShape(layer1)];
      applySwatch('#B53031', { name: 'Cut', type: 'blocked' });

      expect(mockMoveElementsToLayer).not.toHaveBeenCalled();
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockSetSelectedLayers).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockOpenMessage).toHaveBeenCalledTimes(1);

      const { content, key, level } = mockOpenMessage.mock.calls[0][0];

      expect(key).toBe(LAYER_UNAVAILABLE_MESSAGE_KEY);
      expect(level).toBe('warning');
      expect(content.props.role).toBe('alert');
      expect(content.props.children).toBe('Layer “Cut” is locked or hidden. Unlock and show it to move objects to it.');
    });

    test('objects on a printing layer: asks first; cancelling creates, moves and deletes nothing', () => {
      const print = mockMakeLayer('Print', '#333333', LayerModule.PRINTER);

      mockSelection = [addShape(print)];
      applySwatch('#B53031', { type: 'new' });

      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp.mock.calls[0][0]).toMatchObject({ id: 'move layer', messageIcon: 'notice' });
      expect(mockPopUp.mock.calls[0][0].caption).toContain('Layer 2');
      expect(layerNames()).toEqual(['Layer 1', 'Print']);

      mockPopUp.mock.calls[0][0].onConfirm();

      // a printing layer's parameters would make the new layer a printing layer: defaults instead
      expect(mockCreateLayer).toHaveBeenCalledWith(
        'Layer 2',
        expect.objectContaining({ configFrom: undefined, hexCode: '#B53031' }),
      );
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(layerNames()).toEqual(['Layer 1', 'Layer 2']);
    });

    test('objects on a printing layer moving to an existing laser layer: the same question first', () => {
      const print = mockMakeLayer('Print', '#333333', LayerModule.PRINTER);

      mockMakeLayer('Cut', '#B53031');
      mockSelection = [addShape(print)];
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockMoveElementsToLayer).not.toHaveBeenCalled();
      expect(mockPopUp.mock.calls[0][0].caption).toContain('Cut');

      mockPopUp.mock.calls[0][0].onConfirm();
      expect(mockMoveElementsToLayer).toHaveBeenCalledTimes(1);
      expect(layerNames()).toEqual(['Layer 1', 'Cut']);
    });
  });
});
