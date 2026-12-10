const mockCreateLayer = jest.fn();
const mockExportPaths = jest.fn();
const mockPlaceNewContent = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockBatchCommand = jest.fn();
const mockUnapply = jest.fn();
const mockShowCutSettingsNotice = jest.fn();
const mockLayerManager = {
  getCurrentLayerName: jest.fn(),
  getSelectedLayers: jest.fn(),
  hasLayer: jest.fn(),
  resync: jest.fn(),
  setSelectedLayers: jest.fn(),
};
const mockSelection = {
  clearSelection: jest.fn(),
  getSelectedElements: jest.fn(),
  isTempGroup: jest.fn(),
  selectOnly: jest.fn(),
  tempGroupSelectedElements: jest.fn(),
};

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (...args: any[]) => mockCreateLayer(...args),
}));
jest.mock('@core/helpers/generator/exportPaths', () => ({
  exportPathsToSvgCanvas: (...args: any[]) => mockExportPaths(...args),
}));
jest.mock(
  '@core/app/svgedit/operations/placeNewContent',
  () =>
    (...args: any[]) =>
      mockPlaceNewContent(...args),
);
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    unapply = mockUnapply;

    constructor(text: string) {
      mockBatchCommand(text);
    }
  },
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => mockLayerManager);
jest.mock('@core/app/svgedit/selection', () => mockSelection);
jest.mock('@core/app/components/Generators/cutSettingsNotice', () => ({
  showCutSettingsNotice: (...args: any[]) => mockShowCutSettingsNotice(...args),
}));

import { importRecipeBuild } from './exportToCanvas';
import type { RecipeBuild } from './types';

const coaster: RecipeBuild = {
  cut: ['M0,0L900,0L900,900Z'],
  engrave: ['M1,1L2,2Z', 'M3,3L4,4Z'],
  font: null,
  heightMm: 90,
  widthMm: 90,
};

const layerElement = (name: string) => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  g.setAttribute('data-name', name);

  return g;
};

describe('importRecipeBuild', () => {
  const previous = [document.createElementNS('http://www.w3.org/2000/svg', 'rect')];

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.append(previous[0]);
    // a layer of the same name already exists: the new one gets a unique name
    mockCreateLayer.mockImplementation((name: string) => ({ layer: layerElement(`${name} 1`), name: `${name} 1` }));
    mockExportPaths.mockImplementation(async (paths: SVGPathElement[]) => paths.map((path) => path.cloneNode()));
    mockLayerManager.getSelectedLayers.mockReturnValue(['Layer 1']);
    mockLayerManager.getCurrentLayerName.mockReturnValue('Layer 1');
    mockLayerManager.hasLayer.mockReturnValue(true);
    mockSelection.getSelectedElements.mockReturnValue(previous);
    mockSelection.isTempGroup.mockReturnValue(false);
  });

  test('one undo step: engrave layer, then cut layer, placed and selected together, with the cut notice', async () => {
    await expect(importRecipeBuild('coaster', coaster)).resolves.toBe(true);

    expect(mockBatchCommand).toHaveBeenCalledTimes(1);

    const batch = mockAddCommandToHistory.mock.calls[0][0];

    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockCreateLayer.mock.calls).toEqual([
      ['Coaster - Engrave', { hexCode: '#ff7a45', parentCmd: batch }],
      ['Coaster - Cut', { hexCode: '#000000', parentCmd: batch }],
    ]);
    // each layer is current while its paths are added
    expect(mockLayerManager.setSelectedLayers.mock.calls).toEqual([[['Coaster - Engrave 1']], [['Coaster - Cut 1']]]);

    const [engravePaths] = mockExportPaths.mock.calls[0];
    const [cutPaths] = mockExportPaths.mock.calls[1];

    expect(engravePaths.map((path: SVGPathElement) => [path.getAttribute('d'), path.getAttribute('fill')])).toEqual([
      ['M1,1L2,2Z', '#000'],
      ['M3,3L4,4Z', '#000'],
    ]);
    expect(cutPaths.map((path: SVGPathElement) => [path.getAttribute('fill'), path.getAttribute('stroke')])).toEqual([
      ['none', '#000'],
    ]);
    // at the origin, 1:1: the build is already in scene units
    expect(mockExportPaths.mock.calls[0].slice(1)).toEqual([{ x: 0, y: 0 }, batch]);

    const created = mockPlaceNewContent.mock.calls[0][0];

    expect(created).toHaveLength(3);
    expect(mockPlaceNewContent).toHaveBeenCalledWith(created, batch);
    expect(mockSelection.selectOnly).toHaveBeenCalledWith(created, true);
    expect(mockSelection.tempGroupSelectedElements).toHaveBeenCalledTimes(1);
    // the notice names the cut layer as it was actually created
    expect(mockShowCutSettingsNotice).toHaveBeenCalledWith([{ element: expect.anything(), name: 'Coaster - Cut 1' }]);
    expect(mockShowCutSettingsNotice.mock.calls[0][0][0].element.getAttribute('data-name')).toBe('Coaster - Cut 1');
    expect(mockUnapply).not.toHaveBeenCalled();
  });

  test('nothing to engrave: only the cut layer', async () => {
    await importRecipeBuild('coaster', { ...coaster, engrave: [] });

    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
    expect(mockCreateLayer.mock.calls[0][0]).toBe('Coaster - Cut');
  });

  test('nameplate: its own layer names, holes cut before the plate', async () => {
    await importRecipeBuild('nameplate', { ...coaster, cut: ['M1Z', 'M2Z', 'M3Z'], engrave: ['M4Z'] });

    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual(['Nameplate - Engrave', 'Nameplate - Cut']);
    expect(mockExportPaths.mock.calls[1][0].map((path: SVGPathElement) => path.getAttribute('d'))).toEqual([
      'M1Z',
      'M2Z',
      'M3Z',
    ]);
  });

  test('a failure between layers rolls everything back and restores the selection', async () => {
    mockExportPaths
      .mockImplementationOnce(async (paths: SVGPathElement[]) => paths)
      .mockRejectedValueOnce(new Error('boom'));

    await expect(importRecipeBuild('coaster', coaster)).rejects.toThrow('boom');

    expect(mockUnapply).toHaveBeenCalledTimes(1);
    expect(mockLayerManager.resync).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockPlaceNewContent).not.toHaveBeenCalled();
    expect(mockShowCutSettingsNotice).not.toHaveBeenCalled();
    expect(mockSelection.selectOnly).toHaveBeenCalledWith(previous, true);
    expect(mockLayerManager.setSelectedLayers).toHaveBeenLastCalledWith(['Layer 1'], 'Layer 1');

    // a retry imports normally
    await expect(importRecipeBuild('coaster', coaster)).resolves.toBe(true);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('missing paths count as a failure', async () => {
    mockExportPaths.mockResolvedValueOnce([]);

    await expect(importRecipeBuild('coaster', coaster)).rejects.toThrow();
    expect(mockUnapply).toHaveBeenCalledTimes(1);
  });

  test('a temporary group that was selected comes back as one', async () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const children = [0, 1].map(() => document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    group.append(...children);
    document.body.append(group);
    mockSelection.getSelectedElements.mockReturnValue([group]);
    mockSelection.isTempGroup.mockReturnValue(true);
    mockCreateLayer.mockImplementationOnce(() => {
      throw new Error('no layer');
    });

    await expect(importRecipeBuild('coaster', coaster)).rejects.toThrow('no layer');

    expect(mockSelection.selectOnly).toHaveBeenCalledWith(children, true);
    expect(mockSelection.tempGroupSelectedElements).toHaveBeenCalledTimes(1);
  });

  test('a second activation while an import runs does nothing', async () => {
    let release!: () => void;

    mockExportPaths.mockImplementationOnce(
      (paths: SVGPathElement[]) => new Promise((resolve) => (release = () => resolve(paths))),
    );

    const first = importRecipeBuild('coaster', coaster);

    await expect(importRecipeBuild('coaster', coaster)).resolves.toBe(false);

    release();

    await expect(first).resolves.toBe(true);
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });
});
