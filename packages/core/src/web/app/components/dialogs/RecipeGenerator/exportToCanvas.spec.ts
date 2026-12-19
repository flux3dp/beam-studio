const mockCreateLayer = jest.fn();
const mockExportPaths = jest.fn();
const mockPlaceNewContent = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockBatchCommand = jest.fn();
const mockUnapply = jest.fn();
const mockShowCutSettingsNotice = jest.fn();
const mockLayerManager = {
  getCurrentLayerName: jest.fn(),
  getLayerByName: jest.fn(),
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

const readKit = (layer: Element) => {
  const json = layer.getAttribute('data-recipe-kit');

  if (!json) throw new Error('Missing recipe kit');

  const record = JSON.parse(json);

  if (!record || typeof record !== 'object' || !('id' in record) || typeof record.id !== 'string' || !record.id) {
    throw new Error('Expected a recipe kit with an ID');
  }

  return record;
};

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

  test('replaces just the fitted inscription with one editable text element', async () => {
    await importRecipeBuild('coaster', {
      ...coaster,
      font: { family: 'Custom Face', postscriptName: 'CustomFace-Bold', weight: 700 },
      labels: { 1: { size: 48, text: 'A & B', x: 15, y: 32 } },
    });

    const [motif, label] = mockExportPaths.mock.calls[0][0];

    expect(motif.localName).toBe('path');
    expect(label.localName).toBe('text');
    expect(label).toHaveAttribute('font-postscript', 'CustomFace-Bold');
    expect(label).toHaveAttribute('font-weight', '700');
    expect(label).toHaveAttribute('font-size', '48');
    expect(label.querySelector('tspan')).toHaveAttribute('x', '15');
    expect(label.querySelector('tspan')).toHaveAttribute('y', '32');
    expect(label.textContent).toBe('A & B');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('a custom project retains the operation order and one undo step', async () => {
    await importRecipeBuild({ title: 'Paw tag' }, coaster);
    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual(['Paw tag - Engrave', 'Paw tag - Cut']);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test.each([true, false])('imports editable folds on a separate layer, dashed %s', async (dashed) => {
    const score: RecipeBuild['score'] = { dash: dashed ? [15, 8] : undefined, paths: ['M10 50H80', 'M85 10V90'] };

    await importRecipeBuild({ title: 'Carton' }, { ...coaster, engrave: [], score });
    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual(['Carton - Score', 'Carton - Cut']);

    const inserted = mockPlaceNewContent.mock.calls[0][0] as SVGElement[];

    expect(inserted.map((elem) => elem.getAttribute('stroke-dasharray'))).toEqual(
      dashed ? ['15 8', '15 8', null] : [null, null, null],
    );
    expect(inserted.every((elem) => elem.getAttribute('fill') === 'none')).toBe(true);
    expect(mockSelection.selectOnly).toHaveBeenCalledWith(inserted, true);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('rolls back the score layer when the following cut fails', async () => {
    mockExportPaths.mockResolvedValueOnce([document.createElementNS('http://www.w3.org/2000/svg', 'path')]);
    mockExportPaths.mockRejectedValueOnce(new Error('Cut failed'));

    const build = { ...coaster, engrave: [], score: { paths: ['M10 50H80'] } };

    await expect(importRecipeBuild({ title: 'Carton' }, build)).rejects.toThrow('Cut failed');
    expect(mockUnapply).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockSelection.selectOnly).toHaveBeenCalledWith(previous, true);
  });

  const layers: RecipeBuild = {
    ...coaster,
    cut: ['M0 0L900 0L900 900Z', 'M0 0H100V100H0Z'],
    engrave: [],
    pages: [[1], [0]],
    parts: [0, 1].map((i) => ({
      cuts: [i],
      name: 'Slice ' + i,
      position: [0, 0, i * 3],
      rotation: [0, 0, 0, 1],
      thickness: 3,
    })),
  };

  test('places all cut sheets together, selects only page one and preserves each part in the same undo batch', async () => {
    const setVisible = jest.fn();

    mockLayerManager.getLayerByName.mockReturnValue({ setVisible });
    await importRecipeBuild({ title: 'Stack' }, layers);
    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual(['Stack - Cut 2/2', 'Stack - Cut 1/2']);
    expect(mockLayerManager.getLayerByName).toHaveBeenCalledWith('Stack - Cut 2/2 1');
    expect(setVisible).toHaveBeenCalledWith(false, { addToHistory: false });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent.mock.calls[0][0]).toHaveLength(2);

    const selected = mockSelection.selectOnly.mock.calls[0][0];

    expect(selected).toHaveLength(1);
    expect(selected[0].getAttribute('d')).toBe(layers.cut[1]);
    expect(selected[0].getAttribute('data-recipe-cut')).toBe('c1');

    const sheets = mockShowCutSettingsNotice.mock.calls[0][0] as Array<{ element: SVGGElement }>;
    const records = sheets.map(({ element }) => readKit(element));

    expect(records).toMatchObject([
      { page: 0, parts: [{ cuts: [1] }] },
      { id: records[0].id, page: 1, parts: [{ cuts: [0] }] },
    ]);
  });

  test('rolls back all pages if one of the hidden layers is unavailable', async () => {
    mockLayerManager.getLayerByName.mockReturnValueOnce(null);
    await expect(importRecipeBuild({ title: 'Stack' }, layers)).rejects.toThrow('Missing cut layer');
    expect(mockUnapply).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockShowCutSettingsNotice).not.toHaveBeenCalled();
    expect(mockSelection.selectOnly).toHaveBeenCalledWith(previous, true);
  });

  test('keeps the frame caption on its first sheet and rejects ambiguous engraving', async () => {
    const withCaption = { ...layers, engrave: coaster.engrave };

    await expect(importRecipeBuild({ title: 'Frame' }, withCaption)).rejects.toThrow();
    expect(mockCreateLayer).not.toHaveBeenCalled();
    mockLayerManager.getLayerByName.mockReturnValue({ setVisible: jest.fn() });
    await importRecipeBuild({ title: 'Frame' }, { ...withCaption, engraveOnFirstPage: true });
    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual([
      'Frame - Engrave 1/2',
      'Frame - Cut 2/2',
      'Frame - Cut 1/2',
    ]);
    expect(mockSelection.selectOnly.mock.calls[0][0]).toHaveLength(3);
    expect(mockPlaceNewContent.mock.calls[0][0]).toHaveLength(4);
  });

  test('pairs each batch engraving with its cut sheet and selects only sheet one', async () => {
    const setVisible = jest.fn();

    mockLayerManager.getLayerByName.mockReturnValue({ setVisible });

    const batch = { ...layers, engrave: coaster.engrave, engravePages: [[1], [0]] };

    await importRecipeBuild({ title: 'Tags' }, batch);
    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual([
      'Tags - Engrave 2/2',
      'Tags - Cut 2/2',
      'Tags - Engrave 1/2',
      'Tags - Cut 1/2',
    ]);

    const [back, , front, first] = mockCreateLayer.mock.results.map(({ value }) => value.layer as SVGGElement);
    const record = readKit(first);

    expect(front.getAttribute('data-recipe-marks')).toBe(record.id + '/0');
    expect(back.getAttribute('data-recipe-marks')).toBe(record.id + '/1');
    expect(setVisible).toHaveBeenCalledTimes(2);
    expect(mockSelection.selectOnly.mock.calls[0][0].map((p: SVGPathElement) => p.getAttribute('d'))).toEqual([
      batch.engrave[1],
      batch.cut[1],
    ]);
    expect(mockPlaceNewContent.mock.calls[0][0]).toHaveLength(4);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockShowCutSettingsNotice.mock.calls[0][0]).toHaveLength(2);
  });

  test('rejects invalid engraving assignments before touching the canvas', async () => {
    const batch = { ...layers, engrave: coaster.engrave };
    const insert = (engravePages: number[][], engraveOnFirstPage = false) =>
      importRecipeBuild({ title: 'Tags' }, { ...batch, engraveOnFirstPage, engravePages });

    await expect(insert([[0], [0]])).rejects.toThrow();
    await expect(insert([[0], []])).rejects.toThrow();
    await expect(insert([[1, 0]])).rejects.toThrow();
    await expect(insert([[0], [2]])).rejects.toThrow();
    await expect(insert([[0], [1]], true)).rejects.toThrow();
    expect(mockCreateLayer).not.toHaveBeenCalled();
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
