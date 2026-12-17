import type { ReactElement } from 'react';

import { sprintf } from 'sprintf-js';

const mockShowDialog = jest.fn();
const mockDismiss = jest.fn();
const mockFont = jest.fn();
const mockBounds = jest.fn();
const mockNextId = jest.fn();

jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockShowDialog(...args),
  isIdExist: () => mockShowDialog.mock.calls.length > mockDismiss.mock.calls.length,
  popDialogById: () => mockDismiss(),
}));
jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({ canSwitchCanvas: () => true }));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: jest.fn(),
  multiSelect: jest.fn(),
  tempGroupSelectedElements: jest.fn(),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => mockBounds() }));
jest.mock('@core/helpers/fonts/fontHelper', () => ({ findFont: () => mockFont() }));
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getDefaultModule: () => 15 }));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/device/promark/promark-info', () => ({ getPromarkInfo: () => ({}) }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (value: unknown) => void) =>
    callback({ Canvas: { call: jest.fn(), getNextId: () => mockNextId() } }),
}));
jest.mock('./singleton', () => {
  const { MemoryClipboard } = jest.requireActual('./class/MemoryClipboard');

  return { clipboardCore: new MemoryClipboard() };
});
jest.mock('./layers/PasteLayersDialog', () => ({
  __esModule: true,
  default: () => null,
  PasteResult: () => null,
}));

import alertCaller from '@core/app/actions/alert-caller';
import { annotateLayerDpmm } from '@core/app/actions/beambox/export/annotateLayerDpmm';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import i18n from '@core/helpers/i18n';
import { initLayerConfig } from '@core/helpers/layer/layer-config-helper';

import { copySelectedElements, prepareCopy } from './actions/copy';
import { canPasteWithLayers } from './canPasteWithLayers';
import type { PastePlan } from './layers/plan';
import { allocateNames } from './layers/plan';
import { pasteWithLayers } from './pasteWithLayers';
import { clipboardCore } from './singleton';
import { useClipboardStore } from './useClipboardStore';

const t = i18n.lang.paste_layers;
const node = (id: string) => document.querySelector<SVGElement>(`#${id}`)!;
const preview = () => {
  const dialog = mockShowDialog.mock.lastCall?.[1] as ReactElement<{
    onClose: () => void;
    onConfirm: () => Promise<void>;
    plan: PastePlan;
  }>;

  return dialog.props;
};
const copy = async (...ids: string[]) => {
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue(ids.map(node));
  await copySelectedElements();
  expect(canPasteWithLayers()).toBe(false);
  layerManager.setActiveCanvas('back');
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([node('prior')]);
  expect(canPasteWithLayers()).toBe(true);
};

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  useDocumentStore.setState({ rotary_mode: false, workarea: 'fbm1' });
  Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
  Object.assign(document, { fonts: { check: () => true } });
  Object.assign(window, { CSS: { escape: (value: string) => value } });
  mockBounds.mockReturnValue({ height: 50, width: 200, x: 30, y: 40 });
  mockFont.mockReturnValue({ family: 'Sans', postscriptName: 'Sans' });
  mockNextId.mockImplementation(() => `pasted_${mockNextId.mock.calls.length}`);
  document.body.innerHTML = `<svg id="svgcontent">
    <metadata class="beam-canvases">{"canvases":[{"id":"c0","name":"Front"},{"id":"back","name":"Back"}],"version":1}</metadata>
    <g class="layer" data-color="#333333"><title>Frame</title>
      <rect id="outline" x="12.34" transform="rotate(30 100 200)"/><rect id="unselected"/><rect id="marker"/>
    </g>
    <g class="layer" data-color="#333333" id="blue"><title>Label</title>
      <text id="name" font-family="Sans" font-postscript="Sans"><tspan id="line">Nia</tspan></text>
      <g id="group"><rect id="nested"/></g>
    </g>
    <g class="layer" data-canvas-id="back" data-lock="true" display="none"><title>Frame copy</title></g>
    <g class="layer" data-canvas-id="back" data-strength="15"><title>Frame</title><rect id="prior"/></g>
  </svg>`;
  layerManager.reset(document.querySelector('svg')!, true);
  layerManager.getAllLayers().forEach((layer) => initLayerConfig(layer.getGroup()));
  node('blue').setAttribute('style', 'cursor: move; pointer-events: inherit;');
  node('blue').setAttribute('data-strength', '12.345');
  node('blue').setAttribute('data-speed', '78.9');
  node('blue').setAttribute('data-dpi', 'high');
  node('blue').setAttribute('data-repeat', '3');
  node('blue').setAttribute('data-materialId', 'old-material');
});

afterEach(() => {
  jest.restoreAllMocks();
  document.body.replaceChildren();
});

it('keeps a detached local snapshot and reserves unoccupied display names before numbering copies', async () => {
  expect(allocateNames(['A', 'A copy', 'B@@draft'], ['A'], 'back')).toEqual(['A copy 2', 'A copy', 'B@draft']);
  await copy('marker', 'name', 'outline');
  expect(navigator.clipboard.writeText).not.toHaveBeenCalledWith(expect.stringContaining('data-strength'));
  node('blue').setAttribute('data-strength', '30');
  node('line').textContent = 'Eva';
  await pasteWithLayers();

  const { plan } = preview();

  expect(plan).toMatchObject({ destination: 'Back', overlap: true, source: 'Front' });
  expect(plan.layers.map(({ target }) => target)).toEqual(['Label', 'Frame copy 2']);
  expect(plan.layers[1].items.map(({ element }) => element.id)).toEqual(['outline', 'marker']);
  expect(plan.layers[0].items[0].element.textContent).toBe('Nia');
  expect(plan.layers[0].settings).toEqual({ dpi: 'high', power: 12.345, repeat: 3, speed: 78.9 });
  preview().onClose();
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(layerManager.getNumLayers()).toBe(2);
  expect(selectionManager.clearSelection).not.toHaveBeenCalled();
  expect(useClipboardStore.getState().counter).toBe(0);
});

it('creates independent custom layers, undoes all layers and redoes independently of the new clipboard', async () => {
  await copy('outline', 'name');
  await pasteWithLayers();
  await preview().onConfirm();
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(layerManager.getCanvasDisplayNames()).toEqual(['Frame copy', 'Frame', 'Frame copy 2', 'Label']);
  expect(layerManager.getCurrentLayerName()).toBe('Label@@back');

  const text = layerManager.getCurrentLayerElement()!;
  const frame = layerManager.getLayerElementByName('Frame copy 2@@back')!;

  expect(text.getAttribute('data-strength')).toBe('12.345');
  expect(text.getAttribute('data-speed')).toBe('78.9');
  expect(text.getAttribute('data-dpi')).toBe('high');
  expect(text.getAttribute('data-repeat')).toBe('3');
  expect(text.getAttribute('data-configName')).toBe(' ');
  expect(text.hasAttribute('data-materialId')).toBe(false);
  expect(text.querySelector('tspan')?.id).not.toBe('line');
  expect(frame.querySelector('rect')?.getAttribute('transform')).toBe('rotate(30 100 200)');
  expect(frame.querySelectorAll('rect')).toHaveLength(1);
  expect(node('prior').parentElement?.getAttribute('data-strength')).toBe('15');
  expect(useClipboardStore.getState().counter).toBe(0);
  await clipboardCore.copyElements([node('prior')]);
  expect(canPasteWithLayers()).toBe(false);
  undoManager.undo();
  layerManager.resync();
  await Promise.resolve();
  expect(layerManager.getNumLayers()).toBe(2);
  expect(selectionManager.multiSelect).toHaveBeenLastCalledWith([node('prior')]);
  expect(layerManager.getCurrentLayerName()).toBe('Frame@@back');
  undoManager.redo();
  layerManager.resync();
  await Promise.resolve();
  expect(layerManager.getCurrentLayerElement()).toBe(text);
  expect(text.querySelector('tspan')?.textContent).toBe('Nia');
  expect(frame.isConnected).toBe(true);
});

it('supports a single-layer selection even without an origin hint and invalidates it on Cut or document replacement', async () => {
  await copy('outline');
  await pasteWithLayers();
  expect(preview().plan.layers).toHaveLength(1);
  preview().onClose();
  await prepareCopy([node('prior')]);
  expect(useClipboardStore.getState().layerCopy).toBeUndefined();
  layerManager.setActiveCanvas('c0');
  await copy('marker');
  notifyDocumentReplaced();
  expect(useClipboardStore.getState().layerCopy).toBeUndefined();
});

it.each(['clipboard', 'canvas', 'source', 'history', 'occupied'])(
  'rejects a changed %s on confirmation',
  async (change) => {
    await copy('outline');
    await pasteWithLayers();

    if (change === 'clipboard') jest.spyOn(clipboardCore, 'getRawData').mockResolvedValueOnce(null);

    if (change === 'canvas') layerManager.setActiveCanvas('c0');

    if (change === 'source') useCanvasesStore.setState({ canvases: [{ id: 'back', name: 'Back' }] });

    if (change === 'history') undoManager.resetUndoStack();

    if (change === 'occupied') jest.spyOn(layerManager, 'getCanvasDisplayNames').mockReturnValue(['Frame', 'Another']);

    await preview().onConfirm();
    expect(alertCaller.popUp).toHaveBeenCalledWith(expect.objectContaining({ message: t.changed }));
    expect(undoManager.getUndoStackSize()).toBe(0);
  },
);

it.each(['data-kerf', 'data-ref', 'data-clipRect', 'data-unknown', 'data-lock', 'data-module', 'data-dpi'])(
  'refuses a mixed selection with %s',
  async (attribute) => {
    node('blue').setAttribute(attribute, attribute === 'data-lock' ? 'true' : '1');
    await copy('outline', 'name');
    await pasteWithLayers();
    expect(mockShowDialog).not.toHaveBeenCalled();
    expect(alertCaller.popUp).toHaveBeenCalled();
    expect(undoManager.getUndoStackSize()).toBe(0);
  },
);

it('checks the actual font face and copied characters and refuses an unloaded web font', async () => {
  const check = jest.fn(() => false);

  Object.assign(document, { fonts: { check } });
  node('name').setAttribute('font-weight', '700');
  node('name').setAttribute('font-family', "'Sans'");
  await copy('name');
  await pasteWithLayers();
  expect(check).toHaveBeenCalledWith('normal 700 1em "Sans"', 'Nia');
  expect(mockShowDialog).not.toHaveBeenCalled();
  expect(undoManager.getUndoStackSize()).toBe(0);
});

it.each(['group', 'nested', 'font', 'bounds', 'mode', 'locked'])('blocks %s before preview', async (reason) => {
  if (reason === 'bounds') mockBounds.mockReturnValue({ height: 10, width: 10, x: -1, y: 10 });

  if (reason === 'font') mockFont.mockReturnValue({ postscriptName: 'Fallback' });

  await copy('outline', ['group', 'nested'].includes(reason) ? reason : 'name');

  if (reason === 'mode') useDocumentStore.setState({ rotary_mode: true });

  if (reason === 'locked') layerManager.getCurrentLayerElement()!.setAttribute('data-lock', 'true');

  await pasteWithLayers();
  expect(mockShowDialog).not.toHaveBeenCalled();
  expect(alertCaller.popUp).toHaveBeenCalled();
  expect(undoManager.getUndoStackSize()).toBe(0);

  if (reason === 'font') {
    expect(alertCaller.popUp).toHaveBeenCalledWith(expect.objectContaining({ message: sprintf(t.font, 'Nia') }));
  }
});

it.each(['layer', 'object'])('rolls back a second %s failure with no additional history', async (step) => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await copy('outline', 'name');
  await pasteWithLayers();

  if (step === 'layer') {
    const createLayer = layerManager.createLayer;

    jest.spyOn(layerManager, 'createLayer').mockImplementationOnce(createLayer).mockReturnValueOnce(null);
  } else {
    mockNextId.mockReturnValueOnce('first').mockImplementationOnce(() => {
      throw new Error('Interrupted insert');
    });
  }

  await preview().onConfirm();
  expect(alertCaller.popUp).toHaveBeenCalledWith(expect.objectContaining({ message: t.failed }));
  expect(layerManager.getCanvasDisplayNames()).toEqual(['Frame copy', 'Frame']);
  expect(selectionManager.multiSelect).toHaveBeenLastCalledWith([node('prior')]);
  expect(undoManager.getUndoStackSize()).toBe(0);
});

it('copies effective settings after job preparation without carrying over the derived density', async () => {
  annotateLayerDpmm(null);

  const source = node('blue');

  expect(source.hasAttribute('data-dpmm')).toBe(true);
  await copy('outline', 'name');
  await pasteWithLayers();
  expect(mockShowDialog).toHaveBeenCalledTimes(1);
  await preview().onConfirm();

  const pasted = layerManager.getCurrentLayerElement()!;

  expect(pasted).toHaveAttribute('data-dpi', 'high');
  expect(pasted).toHaveAttribute('data-strength', '12.345');
  expect(pasted).toHaveAttribute('data-speed', '78.9');
  expect(pasted).not.toHaveAttribute('data-dpmm');
  expect(source.hasAttribute('data-dpmm')).toBe(true);
});

it('copies rectangles pasted earlier from multiple layers without carrying origin hints', async () => {
  node('outline').setAttribute('data-origin-layer', 'Frame');
  await copy('outline');
  await pasteWithLayers();
  expect(mockShowDialog).toHaveBeenCalledTimes(1);
  expect(preview().plan.layers[0].items[0].element).not.toHaveAttribute('data-origin-layer');
});

it('rejects a destination hidden with inline styles at confirmation', async () => {
  await copy('outline');
  await pasteWithLayers();
  layerManager.getCurrentLayerElement()!.style.visibility = 'hidden';
  await preview().onConfirm();
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(alertCaller.popUp).toHaveBeenCalledWith(expect.objectContaining({ message: t.target }));
});

it('requests a fresh preview when an empty destination gains artwork during review', async () => {
  await copy('outline');
  node('prior').remove();
  await pasteWithLayers();
  expect(preview().plan.overlap).toBe(false);
  layerManager.getCurrentLayerElement()!.append(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
  await preview().onConfirm();
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(alertCaller.popUp).toHaveBeenCalledWith(expect.objectContaining({ message: t.changed }));
});

it('rejects a tspan that needs an unavailable font despite a loaded parent face', async () => {
  node('line').setAttribute('font-family', 'Unloaded');
  node('line').setAttribute('font-postscript', 'Unloaded-Regular');
  await copy('name');
  await pasteWithLayers();
  expect(mockShowDialog).not.toHaveBeenCalled();
  expect(alertCaller.popUp).toHaveBeenCalledWith(expect.objectContaining({ message: sprintf(t.font, 'Nia') }));
});
