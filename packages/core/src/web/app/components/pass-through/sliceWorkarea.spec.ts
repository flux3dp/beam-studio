import progressCaller from '@core/app/actions/progress-caller';
import NS from '@core/app/constants/namespaces';
import { changeDocumentStoreValue } from '@core/app/stores/documentStore';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import { InsertElementCommand } from '@core/app/svgedit/history/history';
import { handlePastedRef } from '@core/app/svgedit/operations/clipboard';
import { deleteUseRef } from '@core/app/svgedit/operations/delete';
import type { IBatchCommand } from '@core/interfaces/IHistory';

const mockRefs = jest.fn();
const mockHistory = jest.fn();
let mockId = 0;
let mockMulti = false;

jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({ prepareSymbolsForSlice: async () => true }));
jest.mock('./canvasManager', () => ({
  PassThroughCanvasManager: { getInstance: () => ({ generateRefImage: mockRefs }) },
}));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/stores/canvases/canvasesStore', () => ({ isMultiCanvasDocument: () => mockMulti }));
jest.mock('@core/app/stores/documentStore', () => ({
  changeDocumentStoreValue: jest.fn(),
  useDocumentStore: { getState: () => ({ workarea: 'ado1' }) },
}));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 2000, width: 500 }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => 'Source',
  getSelectedLayers: () => ['Source'],
  identifyLayers: jest.fn(),
  resync: jest.fn(),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({ handlePastedRef: jest.fn() }));
jest.mock('@core/app/svgedit/operations/delete', () => ({ deleteUseRef: jest.fn() }));
jest.mock('@core/app/svgedit/transform/recalculate', () => ({ recalculateDimensions: jest.fn() }));
jest.mock('@core/app/svgedit/utils/findDef', () => () => document.getElementById('svg_defs'));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 2000, y: 0 }) }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  cloneLayerConfig: jest.fn(),
  writeDataLayer: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (name: string, { parentCmd }: { parentCmd: IBatchCommand }) => {
    const layer = document.createElementNS(NS.SVG, 'g');

    layer.setAttribute('class', 'layer');
    document.getElementById('svgcontent')!.appendChild(layer);
    parentCmd.addSubCommand(new InsertElementCommand(layer));

    return { layer, name };
  },
  getLayerName: (layer: Element) => layer.querySelector('title')!.textContent,
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (args: unknown) => void) =>
    cb({
      Canvas: {
        getNextId: () => 'section_' + ++mockId,
        undoMgr: { addCommandToHistory: (cmd: IBatchCommand) => mockHistory(cmd) },
      },
    }),
}));

import sliceWorkarea from './sliceWorkarea';

const mockBounds = jest.fn();
const previous = Object.getOwnPropertyDescriptor(SVGElement.prototype, 'getBBox');

beforeEach(() => {
  jest.clearAllMocks();
  mockMulti = false;
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  mockBounds.mockReturnValue({ height: 2000, width: 80, x: 0, y: 0 });
  Object.defineProperty(SVGElement.prototype, 'getBBox', { configurable: true, value: mockBounds });
  document.body.innerHTML = `<svg><defs id="svg_defs"><symbol id="pixel" data-bitmap="1"><image/></symbol></defs>
    <svg id="svgcontent"><g class="layer" id="original"><title>Source</title><use data-bitmap="1" href="#pixel" />
      <g data-group-ids="group"><clipPath id="outline"><rect/></clipPath><path clip-path="url(#outline)" /></g></g></svg></svg>`;
});

afterAll(() => {
  if (previous) Object.defineProperty(SVGElement.prototype, 'getBBox', previous);
  else Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
});

it('leaves the source and undo stack alone when reference rendering fails', async () => {
  mockRefs.mockRejectedValueOnce(new Error('decode'));

  const before = document.body.innerHTML;

  await expect(sliceWorkarea(120, { refLayers: true })).rejects.toThrow('decode');
  expect(document.body.innerHTML).toBe(before);
  expect(progressCaller.popById).toHaveBeenCalledWith('slice-workarea');
  expect(mockHistory).not.toHaveBeenCalled();
  expect(changeDocumentStoreValue).not.toHaveBeenCalled();
});

it('removes the measuring clone even if bounds calculation fails', async () => {
  const before = document.body.innerHTML;

  mockBounds.mockImplementationOnce(() => {
    throw new Error('bounds');
  });
  await expect(sliceWorkarea(120)).rejects.toThrow('bounds');
  expect(document.body.innerHTML).toBe(before);
  expect(progressCaller.popById).toHaveBeenCalledWith('slice-workarea');
});

it('rolls back the original layer and all staged sections if deleting a reference fails', async () => {
  const original = document.getElementById('original');
  const before = document.body.innerHTML;

  jest.mocked(deleteUseRef).mockImplementationOnce(() => {
    throw new Error('reference');
  });
  await expect(sliceWorkarea(120)).rejects.toThrow('reference');
  expect(document.getElementById('original')).toBe(original);
  expect(document.body.innerHTML).toBe(before);
  expect(mockHistory).not.toHaveBeenCalled();
  expect(progressCaller.popById).toHaveBeenCalledWith('slice-workarea');
});

it('does not split a replacement drawing after the reference image resolves', async () => {
  mockRefs.mockImplementationOnce(async () => {
    const root = document.getElementById('svgcontent')!;

    root.replaceWith(root.cloneNode(true));

    return [];
  });

  await expect(sliceWorkarea(120, { refLayers: true })).rejects.toThrow();
  expect(document.querySelectorAll('g.layer')).toHaveLength(1);
  expect(changeDocumentStoreValue).not.toHaveBeenCalled();
});

it('keeps section links local, shared pixels intact and every generated definition in a single undo', async () => {
  const original = document.getElementById('original');
  const before = document.body.innerHTML;

  await sliceWorkarea(120);

  const sections = [...document.querySelectorAll('g.layer')];

  expect(sections).toHaveLength(2);
  expect(mockHistory).toHaveBeenCalledTimes(1);

  const command: BatchCommand = mockHistory.mock.calls[0][0];

  for (const layer of sections) {
    const holder = layer.querySelector('g[data-group-ids]')!;

    expect(holder.querySelector('path')!.getAttribute('clip-path')).toBe(
      'url(#' + holder.querySelector('clipPath')!.id + ')',
    );
    expect(layer.querySelector('use')!.getAttribute('href')).toBe('#pixel');
  }
  expect(
    new Set(sections.map((layer) => layer.querySelector('[data-group-ids]')!.getAttribute('data-group-ids'))).size,
  ).toBe(2);
  expect(handlePastedRef).toHaveBeenCalledWith(expect.any(SVGElement), { parentCmd: command });
  command.unapply();
  expect(document.getElementById('original')).toBe(original);
  expect(document.body.innerHTML).toBe(before);
  command.apply();
  expect([...document.querySelectorAll('g.layer')]).toEqual(sections);
});
