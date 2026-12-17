import { act, renderHook } from '@testing-library/react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { usePreparingJob } from '../GoButton/preparingJob';

import { getQueueCanvases, prepareCanvases } from './prepareCanvases';
import { usePinnedPreviewCanvas, usePreviewCanvases } from './previewCanvas';

jest.unmock('zustand');

const mockConvert = jest.fn();
const mockCheck = jest.fn();
const mockRestore = jest.fn();
const mockSelect = jest.fn();
const mockVariable = jest.fn();
const mockActive = () => useCanvasesStore.getState().activeCanvasId;

jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  getConvertEngine: () => ({ convertEngine: mockConvert }),
}));
jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({}));
jest.mock('@core/app/actions/dialog-caller', () => ({ isIdExist: () => false }));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => ({ mode: 2 }) } }));
jest.mock('@core/app/svgedit/canvases/canvasLock', () => ({
  isCanvasSwitchLocked: () => false,
  withCanvasLocked: (fn: () => unknown) => fn(),
}));
jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({ prepareCanvasChange: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => mockActive(),
  getCurrentLayerName: () => 'B',
  getSelectedLayers: () => ['A', 'B'],
  setActiveCanvas: (activeCanvasId: string) => {
    useCanvasesStore.setState({ activeCanvasId });

    return true;
  },
  setSelectedLayers: (...args: unknown[]) => mockRestore(...args),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => [document.querySelector('rect')],
  multiSelect: (...args: unknown[]) => mockSelect(...args),
}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/device/checkOldFirmware', () => () => true);
jest.mock('@core/helpers/i18n', () => ({
  lang: {
    message: { task_calculation_failed: 'failed' },
    production_queue: { document_changed: 'changed', variable_text: 'variable' },
  },
}));
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => mockVariable() }));
jest.mock('../GoButton/checkExportBlockers', () => ({ checkExportBlockers: () => mockCheck() }));
jest.mock('../GoButton/checkModuleCalibration', () => ({ checkModuleCalibration: jest.fn() }));
jest.mock('../GoButton/exportTask', () => ({ warnJobOrigin: jest.fn() }));
jest.mock('../GoButton/handleExportAlerts', () => ({ handleExportAlerts: () => true }));

const device = { version: '1.0' } as IDeviceInfo;
const options = () => ({
  canvasIds: new Set(['c0', 'c2']),
  checkSource: jest.fn(),
  onJob: jest.fn(),
  onProgress: jest.fn(),
  signal: new AbortController().signal,
});

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = `<svg id="svgcontent">
    <g class="layer"><path/></g>
    <g class="layer" data-canvas-id="c1" display="none"><text/></g>
    <g class="layer" data-canvas-id="c1" data-repeat="0"><path/></g>
    <g class="layer" data-canvas-id="c1"><g/></g>
    <g class="layer" data-canvas-id="c2"><rect/></g>
  </svg>`;
  useCanvasesStore.setState({
    activeCanvasId: 'c2',
    canvases: ['one', 'empty', 'three'].map((name, i) => ({ id: 'c' + i, name })),
  });
  mockCheck.mockReturnValue(true);
  mockVariable.mockReturnValue(false);
  mockConvert.mockImplementation(async (_, { onPreviewProgress }) => {
    expect(usePreparingJob.getState()).toBe(true);
    expect(usePinnedPreviewCanvas.getState()).toBe('c2');
    onPreviewProgress('plan', 50);

    return { taskCodeBlob: new Blob([mockActive()]) };
  });
});

afterEach(() => {
  expect(mockActive()).toBe('c2');
  expect(usePinnedPreviewCanvas.getState()).toBeNull();
  expect(usePreparingJob.getState()).toBe(false);
  expect(mockRestore).toHaveBeenCalledWith(['A', 'B'], 'B');
  expect(mockSelect).toHaveBeenCalledWith([document.querySelector('rect')]);
});

it('compiles and uploads fresh jobs in document order, keeping preview pinned', async () => {
  const opts = options();
  const { result } = renderHook(usePreviewCanvases);
  const seen: string[] = [];

  opts.onJob.mockImplementation(async () => {
    expect(result.current.activeCanvasId).toBe('c2');
    seen.push(mockActive());
  });
  await act(async () => {
    expect(await prepareCanvases(device, opts)).toBe(2);
  });
  expect(seen).toEqual(['c0', 'c2']);
  expect(opts.onJob).toHaveBeenNthCalledWith(1, expect.any(Blob), 'one', 0, 2);
  expect(opts.onJob).toHaveBeenNthCalledWith(2, expect.any(Blob), 'three', 1, 2);
  expect(opts.onProgress).toHaveBeenCalledWith('three', 1, 2, 67);
  expect(opts.onProgress).toHaveBeenLastCalledWith('three', 1, 2, 100);
});

it('rejects a blocked second canvas before transferring anything', async () => {
  mockCheck.mockReturnValueOnce(true).mockReturnValueOnce(false);
  await expect(prepareCanvases(device, options())).rejects.toMatchObject({ name: 'AbortError' });
  expect(mockConvert).not.toHaveBeenCalled();
});

it('requires interactive processing for variable text', async () => {
  mockVariable.mockReturnValue(true);
  await expect(prepareCanvases(device, options())).rejects.toThrow('variable');
  expect(mockConvert).not.toHaveBeenCalled();
});

it('never uploads stale output after an edit', async () => {
  const opts = options();

  mockConvert.mockImplementationOnce(() => {
    useHistoryStore.setState(({ version }) => ({ version: version + 1 }));

    return { taskCodeBlob: new Blob(['stale']) };
  });
  await expect(prepareCanvases(device, opts)).rejects.toThrow('changed');
  expect(opts.onJob).not.toHaveBeenCalled();
});

it('stops on upload failure', async () => {
  const opts = options();

  opts.onJob.mockRejectedValueOnce(new Error('offline'));
  await expect(prepareCanvases(device, opts)).rejects.toThrow('offline');
  expect(mockConvert).toHaveBeenCalledTimes(1);
});

it('does not send a cancelled calculation', async () => {
  const controller = new AbortController();
  const opts = options();

  opts.onProgress.mockImplementation((_, __, ___, percent) => {
    if (percent > 0) controller.abort();
  });
  await expect(prepareCanvases(device, { ...opts, signal: controller.signal })).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(opts.onJob).not.toHaveBeenCalled();
});

it('skips a document with only hidden or stopped artwork', async () => {
  document.querySelectorAll('g.layer').forEach((layer) => layer.setAttribute('display', 'none'));
  expect(getQueueCanvases().some(({ eligible }) => eligible)).toBe(false);
  expect(await prepareCanvases(device, { ...options(), canvasIds: new Set() })).toBe(0);
  expect(mockConvert).not.toHaveBeenCalled();
});

it('fails before upload if the parser returns an empty job', async () => {
  const opts = options();

  mockConvert.mockResolvedValueOnce({ taskCodeBlob: new Blob() });
  await expect(prepareCanvases(device, opts)).rejects.toThrow('failed');
  expect(opts.onJob).not.toHaveBeenCalled();
});

it.each(['circle', 'polyline'])('keeps an imported %s as the only artwork on its canvas', async (tag) => {
  document.querySelector('.layer')!.innerHTML = `<${tag}/>`;
  expect(await prepareCanvases(device, options())).toBe(2);
});

it('only preflights and counts chosen canvases', async () => {
  const opts = { ...options(), canvasIds: new Set(['c2']) };

  mockVariable.mockImplementation(() => mockActive() === 'c0');
  expect(await prepareCanvases(device, opts)).toBe(1);
  expect(mockCheck).toHaveBeenCalledTimes(1);
  expect(opts.onJob).toHaveBeenCalledWith(expect.any(Blob), 'three', 0, 1);
});

it('keeps multi-selected artwork eligible by its original layer without ungrouping', async () => {
  const layer = document.querySelector('[data-canvas-id="c2"]')!;

  layer.innerHTML = '<title>Layer</title>';
  layer.insertAdjacentHTML(
    'afterend',
    '<g data-tempgroup="true"><rect data-original-layer="Layer"/><path data-original-layer="Layer"/></g>',
  );
  expect(getQueueCanvases('c2')).toEqual([{ eligible: true, id: 'c2', name: 'three' }]);
  expect(document.querySelector('[data-tempgroup] > rect')).toBeTruthy();
  layer.setAttribute('data-repeat', '0');
  expect(getQueueCanvases('c2')[0].eligible).toBe(false);
  layer.removeAttribute('data-repeat');
  await prepareCanvases(device, options());
});
