const mockGetSelectedElements = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/history/history', () => ({
  MoveElementCommand: class {
    constructor(public elem: Element) {}
  },
}));
jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({
  createBatchCommand: () => {
    const subCommands: unknown[] = [];

    return { addSubCommand: (cmd: unknown) => subCommands.push(cmd), isEmpty: () => subCommands.length === 0 };
  },
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerByName: (name: string) => {
    const group = Array.from(document.querySelectorAll('g.layer')).find(
      (layer) => layer.querySelector(':scope > title')?.textContent === name,
    );

    return group ? { appendChildren: (elems: Element[]) => elems.forEach((elem) => group.appendChild(elem)) } : null;
  },
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockAskMoveInstances = jest.fn();
const mockRewriteSymbolLayer = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({
  askMoveInstances: (...args: any[]) => mockAskMoveInstances(...args),
  rewriteSymbolLayer: (...args: any[]) => mockRewriteSymbolLayer(...args),
}));

import { moveSelectedToLayer, moveWithSymbols } from './moveToLayer';

const byId = (id: string) => document.getElementById(id) as unknown as SVGElement;
const layerOf = (id: string) => byId(id).closest('g.layer')!.querySelector('title')!.textContent;

describe('moveSelectedToLayer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-cut"><g data-symbol-layer="Cut"><rect /></g></symbol>
          <symbol data-symbol-def="def-engrave"><g data-symbol-layer="Engrave"><rect /></g></symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <rect id="rect" />
            <g id="inst" data-symbol-instance="i1" data-symbol-ref="def-cut"><rect /></g>
            <g id="group"><circle /><g id="nested" data-symbol-instance="i2" data-symbol-ref="def-cut"><rect /></g></g>
            <g id="plain-group"><circle /></g>
          </g>
          <g class="layer"><title>Engrave</title>
            <g id="home-group"><g data-symbol-instance="i3" data-symbol-ref="def-engrave"><rect /></g></g>
          </g>
        </svg>
      </svg>`;
  });

  test('moves elements without instances without asking', async () => {
    mockGetSelectedElements.mockReturnValue([byId('rect'), byId('plain-group')]);

    await moveSelectedToLayer('Engrave');

    expect(mockAskMoveInstances).not.toHaveBeenCalled();
    expect(layerOf('rect')).toBe('Engrave');
    expect(layerOf('plain-group')).toBe('Engrave');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('does not ask for a group whose instance is of a symbol on the layer already', async () => {
    mockGetSelectedElements.mockReturnValue([byId('group')]);

    await moveSelectedToLayer('Cut');

    expect(mockAskMoveInstances).not.toHaveBeenCalled();
  });

  test('asks for a group holding an instance; staying keeps the whole group and moves the rest', async () => {
    mockGetSelectedElements.mockReturnValue([byId('rect'), byId('group'), byId('inst')]);
    mockAskMoveInstances.mockResolvedValue('stay');

    await moveSelectedToLayer('Engrave');

    expect(mockAskMoveInstances).toHaveBeenCalledWith('Engrave');
    expect(layerOf('rect')).toBe('Engrave');
    expect(layerOf('group')).toBe('Cut');
    expect(layerOf('inst')).toBe('Cut');
    expect(mockRewriteSymbolLayer).not.toHaveBeenCalled();
    expect(mockMultiSelect).toHaveBeenCalledWith([byId('rect'), byId('group'), byId('inst')]);
  });

  test('moving the symbol moves the group first, so its instance is rebuilt inside it', async () => {
    mockGetSelectedElements.mockReturnValue([byId('group'), byId('inst')]);
    mockAskMoveInstances.mockResolvedValue('rewrite');
    mockRewriteSymbolLayer.mockImplementation(async () => {
      expect(layerOf('group')).toBe('Engrave');
    });

    await moveSelectedToLayer('Engrave');

    expect(mockRewriteSymbolLayer).toHaveBeenCalledWith([byId('inst'), byId('nested')], 'Engrave', expect.anything());
    // a top level instance is not moved: the rewrite rebuilds it on the layer
    expect(layerOf('inst')).toBe('Cut');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('a cancelled symbol move never creates a destination layer', async () => {
    const create = jest.fn();
    const batch = { addSubCommand: jest.fn() } as unknown as Parameters<typeof moveWithSymbols>[2];

    mockAskMoveInstances.mockResolvedValue('cancel');
    expect(await moveWithSymbols([byId('inst')], 'New', batch, create)).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(batch.addSubCommand).not.toHaveBeenCalled();
  });

  test('cancel changes nothing', async () => {
    mockGetSelectedElements.mockReturnValue([byId('rect'), byId('group')]);
    mockAskMoveInstances.mockResolvedValue('cancel');

    await moveSelectedToLayer('Engrave');

    expect(layerOf('rect')).toBe('Cut');
    expect(layerOf('group')).toBe('Cut');
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});
