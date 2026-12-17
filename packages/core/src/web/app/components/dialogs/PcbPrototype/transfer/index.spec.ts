import { CanvasMode } from '@core/app/constants/canvasMode';
import { LaserType } from '@core/app/constants/promark-constants';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import { InsertElementCommand } from '@core/app/svgedit/history/history';

import { getTransferBlock, transferToCanvas } from './index';

const ns = 'http://www.w3.org/2000/svg';
const root = document.createElementNS(ns, 'svg');
const mockLayers = {
  getCurrentLayerName: () => 'Art',
  getSelectedLayers: () => ['Art'],
  resync: jest.fn(),
  setSelectedLayers: jest.fn(),
};
const mockSelection = {
  clearSelection: jest.fn(),
  getSelectedElements: () => [root.firstElementChild],
  isTempGroup: () => false,
  selectOnly: jest.fn(),
};
const mockHistory = jest.fn();
const mockColor = jest.fn();
const mockState = {
  bed: 70,
  busy: false,
  desktop: true,
  'inner-engraving': false,
  laserType: LaserType.UV,
  mode: CanvasMode.Draw,
  mouseMode: 'select',
  ready: true,
  rotary_mode: false,
  uv: true,
  workarea: 'fpm1',
};

jest.mock('@core/app/actions/beambox/constant', () => ({ dpmm: 10 }));
jest.mock('@core/app/constants/workarea-constants', () => ({
  getWorkarea: () => ({ height: mockState.bed, width: mockState.bed }),
}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => mockState } }));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => mockState } }));
jest.mock('@core/app/svgedit/canvases/canvasLock', () => ({
  isCanvasSwitchLocked: () => mockState.busy,
  withCanvasLocked: (task: () => void) => task(),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (batch: BatchCommand) => mockHistory(batch),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  __esModule: true,
  get default() {
    return mockLayers;
  },
}));
jest.mock('@core/app/svgedit/selection', () => ({
  __esModule: true,
  get default() {
    return mockSelection;
  },
}));
jest.mock('@core/app/svgedit/workarea', () => ({
  get boundary() {
    return { maxX: mockState.bed * 10, maxY: mockState.bed * 10, minX: 0, minY: 0 };
  },
}));
jest.mock('@core/helpers/checkFeature', () => ({
  checkFpm1: () => mockState.desktop,
  checkFpm1UV: () => mockState.uv,
}));
jest.mock('@core/helpers/color/updateElementColor', () => () => mockColor());
jest.mock('@core/helpers/device/promark/promark-info', () => ({ getPromarkInfo: () => mockState }));
jest.mock('@core/helpers/i18n', () => ({ getActiveLang: () => 'en' }));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (name: string, { parentCmd }: { parentCmd: BatchCommand }) => {
    const layer = document.createElementNS(ns, 'g');

    root.append(layer);
    parentCmd.addSubCommand(new InsertElementCommand(layer));

    return { layer, name };
  },
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGCanvas: () => window.svgCanvas,
  isSVGEditorReady: () => mockState.ready,
}));

const bounds = { height: 20, width: 30, x: -10, y: 5 };
const polygons = [
  [
    { x: -9, y: 15 },
    { x: -7, y: 15 },
    { x: -7, y: 17 },
    { x: -9, y: 17 },
  ],
  [
    { x: -8.5, y: 15.5 },
    { x: -8, y: 16 },
    { x: -8, y: 15.5 },
  ],
];
const transfer = () => transferToCanvas(polygons, bounds, 'bottom', 'UV', 70);
const original = { ...mockState };

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockState, original);
  document.body.append(root);
  root.replaceChildren(document.createElementNS(ns, 'rect'));
  window.svgCanvas = {
    addSvgElementFromJson: ({ attr }: { attr: Record<string, string> }) => {
      const path = document.createElementNS(ns, 'path');

      for (const [key, value] of Object.entries(attr)) path.setAttribute(key, value);
      root.lastElementChild!.append(path);

      return path;
    },
    getContentElem: () => root,
    getNextId: () => 'art-2',
  };
});

it('inserts one registered, filled compound path in a separate undo step, without a second flip', async () => {
  const other = root.firstChild;

  await transfer();

  const path = root.querySelector('path')!;

  expect(path.getAttribute('d')).toBe('M210,350L230,350L230,330L210,330ZM215,345L220,340L220,345Z');
  expect(path.getAttribute('fill-rule')).toBe('evenodd');
  expect(path.getAttribute('stroke')).toBe('none');
  expect(path.getAttribute('fill')).toBe('#000');
  expect(root.querySelector('[data-power]')).toBeNull();
  expect(mockHistory).toHaveBeenCalledTimes(1);

  const batch: BatchCommand = mockHistory.mock.calls[0][0];

  batch.unapply();
  expect(root.childNodes).toHaveLength(1);
  expect(root.firstChild).toBe(other);
  batch.apply();
  expect(root.querySelector('path')).toBe(path);
  expect(
    new DOMParser().parseFromString(root.outerHTML, 'image/svg+xml').querySelector('path')?.getAttribute('d'),
  ).toBe(path.getAttribute('d'));
});

it('rolls back a partially created layer and restores selection', async () => {
  const other = root.firstChild;

  mockColor.mockImplementationOnce(() => {
    throw new Error('insert failed');
  });
  await expect(transfer()).rejects.toThrow('insert failed');
  expect(root.childNodes).toHaveLength(1);
  expect(mockHistory).not.toHaveBeenCalled();
  expect(mockSelection.selectOnly).toHaveBeenCalledWith([other], true);
  expect(mockLayers.setSelectedLayers).toHaveBeenLastCalledWith(['Art'], 'Art');
});

it.each([
  { workarea: 'fbm1' },
  { rotary_mode: true },
  { 'inner-engraving': true },
  { busy: true },
  { ready: false },
  { mode: CanvasMode.PathPreview },
  { mouseMode: 'textedit' },
  { bed: 200 },
  { desktop: false },
  { uv: false },
  { laserType: LaserType.MOPA },
])('blocks incompatible editor %j', async (patch) => {
  Object.assign(mockState, patch);
  expect(getTransferBlock('UV', 70)).toBeTruthy();
  await expect(transfer()).rejects.toThrow();
  expect(root.childNodes).toHaveLength(1);
});

it('requires explicit MOPA, including on an otherwise compatible Desktop', () => {
  Object.assign(mockState, { bed: 150, laserType: LaserType.Desktop });
  expect(getTransferBlock('MOPA', 150)).toBeTruthy();
  mockState.laserType = LaserType.MOPA;
  expect(getTransferBlock('MOPA', 150)).toBeUndefined();
});

it.each([Number.NaN, Infinity, 999, '0 M0 0'])('rejects invalid coordinates before creating a layer: %s', async (x) => {
  const bad = [{ ...polygons[0][0], x: x as number }, ...polygons[0].slice(1)];

  await expect(transferToCanvas([bad], bounds, 'top', 'UV', 70)).rejects.toThrow();
  expect(mockHistory).not.toHaveBeenCalled();
  expect(root.childNodes).toHaveLength(1);
});
