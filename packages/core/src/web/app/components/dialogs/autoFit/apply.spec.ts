import { currentBitmap, href } from '@core/app/svgedit/bitmapInstances/model';
import { getGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import { BatchCommand, ChangeElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { pasteElements } from '@core/app/svgedit/operations/clipboard/actions/paste';
import { useClipboardStore } from '@core/app/svgedit/operations/clipboard/useClipboardStore';
import selectionManager from '@core/app/svgedit/selection';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import type { ImageDimension } from './AlignModal/dimension';
import apply from './apply';

const mockAppend = jest.fn();
const mockChanged = jest.fn();
const mockLayer = (name: string) => {
  const group = document.getElementById(name)!;

  return {
    appendChildren: (nodes: Element[]) => {
      group.append(...nodes);
      mockAppend();
    },
    getGroup: () => group,
    isVisible: () => group.getAttribute('display') !== 'none',
  };
};
let mockCanvasId: string;

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => mockCanvasId,
  getCurrentLayer: () => mockLayer('Cut'),
  getCurrentLayerElement: () => document.getElementById('Cut'),
  getLayerByName: (name: string) => mockLayer(name),
  getLayerElementByName: (name: string) => document.getElementById(name),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (elem: Element) => {
    const title = elem.closest('g.layer')?.id || elem.getAttribute('data-original-layer')!;

    return { elem: document.getElementById(title), title };
  },
}));
jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({ releaseSelector: jest.fn(), requestSelector: jest.fn() }),
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/warp/draft', () => ({ cancelWarp: jest.fn(), finishWarp: jest.fn() }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/app/svgedit/stl/pasteConversion', () => ({}));
jest.mock('@core/app/svgedit/stl/clipboard', () => ({ syncStlTransformsFromRects: jest.fn() }));
jest.mock('@core/app/svgedit/stl/sync', () => ({}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => jest.requireMock('@core/helpers/symbolMaker'));
jest.mock('@core/app/svgedit/operations/clipboard/singleton', () => {
  const { MemoryClipboard } = jest.requireActual('@core/app/svgedit/operations/clipboard/class/MemoryClipboard');

  return { clipboardCore: new MemoryClipboard() };
});
jest.mock('@core/app/svgedit/operations/clipboard/actions/paste', () => {
  const actual = jest.requireActual('@core/app/svgedit/operations/clipboard/actions/paste');

  return { pasteElements: jest.fn(actual.pasteElements) };
});

// jsdom has no SVG layout or transform lists. For these rectangular fixtures emulate the
// geometry writes and return real undo commands. Selection, grouping, paste and swaps are real.
const members = (elem: Element) =>
  elem.hasAttribute('data-tempgroup')
    ? Array.from(elem.children).filter((child) => !child.hasAttribute('data-imageborder'))
    : [elem];
const number = (elem: Element, key: string) => Number(elem.getAttribute(key));
const mockBox = (elem: Element) => {
  const nodes = members(elem);
  const x = Math.min(...nodes.map((child) => number(child, 'x')));
  const y = Math.min(...nodes.map((child) => number(child, 'y')));
  const width = Math.max(...nodes.map((child) => number(child, 'x') + number(child, 'width'))) - x;
  const height = Math.max(...nodes.map((child) => number(child, 'y') + number(child, 'height'))) - y;

  return { height, width, x, y };
};
const change = (batch: BatchCommand, elem: Element, values: Record<string, number>) => {
  const old = Object.fromEntries(Object.keys(values).map((key) => [key, elem.getAttribute(key)]));

  Object.entries(values).forEach(([key, value]) => elem.setAttribute(key, String(value)));
  batch.addSubCommand(new ChangeElementCommand(elem, old));
};
const mockScale = (elem: Element, box: { x: number; y: number }, sx: number, sy: number) => {
  const cmd = new BatchCommand();

  for (const child of members(elem)) {
    const { height, width, x, y } = mockBox(child);

    change(cmd, child, {
      height: height * sy,
      width: width * sx,
      x: box.x + (x - box.x) * sx,
      y: box.y + (y - box.y) * sy,
    });
  }

  return cmd;
};

jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: (elem: Element) => mockBox(elem) }));
jest.mock('@core/app/svgedit/operations/scaleFromPoint', () => ({
  scaleFromPoint: (...args: Parameters<typeof mockScale>) => mockScale(...args),
}));
jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (dx: number[], dy: number[], elements: Element[]) => {
    const batch = new BatchCommand();

    elements.forEach((elem, i) => {
      if (!dx[i] && !dy[i]) return;

      for (const child of members(elem)) {
        change(batch, child, { x: number(child, 'x') + dx[i], y: number(child, 'y') + dy[i] });
      }
    });

    return batch.isEmpty() ? null : batch;
  },
}));
jest.mock('@core/app/svgedit/transform/rotation', () => ({
  getRotationAngle: (elem: Element) => number(elem, 'angle'),
  setRotationAngle: (elem: Element, angle: number, { parentCmd = new BatchCommand() } = {}) => {
    if (number(elem, 'angle') !== angle) change(parentCmd, elem, { angle });
  },
}));

let mockId = 0;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (value: unknown) => void) =>
    callback({
      Canvas: {
        addCommandToHistory: (cmd: BatchCommand) => undoManager.addCommandToHistory(cmd),
        addSvgElementFromJson: ({ attr }: { attr: Record<string, unknown> }) => {
          const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

          Object.entries(attr).forEach(([key, value]) => group.setAttribute(key, String(value)));

          return group;
        },
        call: (...args: unknown[]) => mockChanged(...args),
        getCurrentDrawing: () => ({
          copyElem: (elem: Element) => Object.assign(elem.cloneNode(true), { id: 'copy' + ++mockId }),
        }),
        getNextId: () => 'selection' + ++mockId,
        pushGroupProperties: jest.fn(),
        restoreRefElems: jest.fn(),
      },
    }),
}));

const contour = (x: number, y: number, degrees = 0): AutoFitContour => ({
  angle: (degrees * Math.PI) / 180,
  bbox: [0, 0, 100, 100],
  center: [x, y],
  contour: [[0, 0]],
});
const dimension: ImageDimension = { height: 20, rotation: 0, width: 20, x: 0, y: 0 };
const node = (id: string) => document.querySelector<SVGSVGElement>('#svgcontent')!.getElementById(id) as SVGElement;
const selected = () => selectionManager.getSelectedElements()[0];
const setScene = () => {
  document.body.innerHTML = `<svg id="svg_defs"><defs/></svg>
    <svg id="svgcontent">
      <g class="layer" id="Cut"><title>Cut</title><rect id="a" x="40" y="40" width="20" height="20"/><path id="after"/></g>
      <g class="layer" id="Photo" data-lock="true"><title>Photo</title>
        <image id="b" x="80" y="40" width="20" height="20" href="data:image/png;base64,AAAA"/>
      </g>
    </svg>`;
  selectionManager.selectOnly([node('a')]);
};
const selectGroup = () => {
  const items = [node('a'), node('b')];

  for (const item of items) {
    item.setAttribute('data-group-ids', 'source nested');
    item.setAttribute('data-group-angles', '15 -20');
  }

  selectionManager.multiSelect(items);

  return selected();
};

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  undoManager.setHandler({
    handleHistoryEvent: (event) => {
      if (event.startsWith('before')) selectionManager.clearSelection();
    },
    renderText: jest.fn(),
  });
  mockId = 0;
  mockCanvasId = 'front';
  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = {
    assignAttributes: (elem: Element, attrs: Record<string, string>) =>
      Object.entries(attrs).forEach(([key, value]) => elem.setAttribute(key, value)),
    getElem: (id: string) => document.getElementById(id),
    getRotationAngleFromTransformList: () => 0,
  };
  Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
  setScene();
});

afterEach(() => {
  selectionManager.clearSelection();
  document.body.replaceChildren();
});

it('records a move with unchanged dimensions and rotation, including the no-op case', async () => {
  const element = selected();

  await apply(element, [contour(50, 50)], 0, dimension, dimension);
  expect(undoManager.getUndoStackSize()).toBe(0);
  await apply(element, [contour(100, 200)], 0, dimension, dimension);
  expect(mockBox(element)).toMatchObject({ x: 90, y: 190 });
  expect(pasteElements).not.toHaveBeenCalled();
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(undoManager.undo()).toBe(true);
  expect(mockBox(element)).toMatchObject({ x: 40, y: 40 });
  expect(undoManager.redo()).toBe(true);
  expect(mockBox(element)).toMatchObject({ x: 90, y: 190 });
});

it('places the rotated image centre and the offset of each copy around a non-first main contour', async () => {
  const element = selected();

  element.setAttribute('angle', '60');
  await apply(element, [contour(130, 240, 90), contour(100, 200), contour(140, 250, -270)], 1, dimension, {
    height: 40,
    rotation: 30,
    width: 60,
    x: 0,
    y: 0,
  });
  selectionManager.clearSelection();

  const [source, first, second] = document.querySelectorAll('#Cut > rect');

  expect(source).toBe(element);
  expect(number(source, 'x')).toBeCloseTo(75.9807621);
  expect(number(source, 'y')).toBeCloseTo(202.3205081);
  expect(number(first, 'x')).toBeCloseTo(77.6794919);
  expect(number(first, 'y')).toBeCloseTo(225.9807621);
  expect(number(second, 'x')).toBeCloseTo(87.6794919);
  expect(number(second, 'y')).toBeCloseTo(235.9807621);
  expect(number(first, 'angle')).toBeCloseTo(120);
  expect(number(second, 'angle')).toBeCloseTo(120);
  expect(undoManager.undo()).toBe(true);
  expect(number(source, 'angle')).toBe(60);
  expect(mockBox(source)).toEqual({ height: 20, width: 20, x: 40, y: 40 });
  expect(undoManager.redo()).toBe(true);
  expect(number(second, 'angle')).toBeCloseTo(120);
});

it('never transforms a replacement selection or a detached element', async () => {
  const element = selected();

  selectionManager.selectOnly([node('b')]);

  const before = document.body.innerHTML;

  await expect(apply(element, [contour(100, 200)], 0, dimension, { ...dimension, width: 45 })).rejects.toThrow();
  expect(document.body.innerHTML).toBe(before);
  expect(selected()).toBe(node('b'));
  element.remove();
  await expect(apply(element, [contour(100, 200)], 0, dimension, dimension)).rejects.toThrow();
  expect(undoManager.getUndoStackSize()).toBe(0);
});

it('applies one private snapshot across layers and remembers each contour angle through undo and redo', async () => {
  const image = node('b');
  const group = selectGroup();
  const init = { ...dimension, width: 60 };
  const placed = { height: 40, rotation: 90, width: 120, x: 50, y: -50 };

  useClipboardStore.setState({ counter: 7, signature: 'user-copy' });
  await apply(group, [contour(100, 200, 170), contour(300, 200, -170), contour(500, 200, 80)], 0, init, placed);
  expect(members(selected())).toHaveLength(6);
  expect(members(selected())).toContain(currentBitmap(image));
  expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  expect(useClipboardStore.getState()).toMatchObject({ counter: 7, signature: 'user-copy' });
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(pasteElements).toHaveBeenCalledTimes(2);

  const calls = jest.mocked(pasteElements).mock.calls;

  expect(calls[0][0].cache).toBe(calls[1][0].cache);
  selectionManager.clearSelection();

  const assertPlaced = () => {
    const cuts = [...document.querySelectorAll('#Cut > rect')];
    const photos = [...document.querySelectorAll('#Photo > use')];

    expect(cuts).toHaveLength(3);
    expect(photos).toHaveLength(3);
    expect(new Set(cuts.map((item) => getGroupIds(item)[0])).size).toBe(3);
    expect(cuts.map(getGroupIds)).toEqual(photos.map(getGroupIds));
    expect(cuts.map((item) => item.getAttribute('data-group-angles'))).toEqual(['105 -20', '125 -20', '15 -20']);
    expect(photos.map((item) => item.getAttribute('data-group-angles'))).toEqual(['105 -20', '125 -20', '15 -20']);
    expect(cuts.map((item) => number(item, 'angle'))).toEqual([90, 110, 0]);
    expect(photos.map((item) => number(item, 'angle'))).toEqual([90, 110, 0]);
    expect(mockBox(cuts[0])).toEqual({ height: 40, width: 40, x: 80, y: 140 });
    expect(mockBox(photos[0])).toEqual({ height: 40, width: 40, x: 80, y: 220 });
    expect(number(cuts[1], 'x')).toBeCloseTo(280 + 40 * Math.sin(Math.PI / 9));
    expect(number(cuts[1], 'y')).toBeCloseTo(180 - 40 * Math.cos(Math.PI / 9));
    expect(new Set(photos.map(href)).size).toBe(1);
    expect(document.querySelectorAll('defs > symbol[data-bitmap]')).toHaveLength(1);
    expect(document.querySelector('[data-tempgroup],[data-imageborder]')).toBeNull();
  };

  assertPlaced();
  for (let i = 0; i < 2; i++) {
    expect(undoManager.undo()).toBe(true);
    expect(node('b')).toBe(image);
    expect(node('a').nextElementSibling?.id).toBe('after');
    expect(node('a').getAttribute('data-group-angles')).toBe('15 -20');
    expect(mockBox(node('a'))).toEqual({ height: 20, width: 20, x: 40, y: 40 });
    expect(mockBox(image)).toEqual({ height: 20, width: 20, x: 80, y: 40 });
    expect(document.querySelectorAll('defs > symbol, use')).toHaveLength(0);
    expect(undoManager.redo()).toBe(true);
    assertPlaced();
  }
});

it('undoes partial pastes, restores selection and permits a new attempt', async () => {
  const image = node('b');
  const group = selectGroup();
  const init = { ...dimension, width: 60 };
  const contours = [contour(110, 200), contour(200, 300), contour(400, 500)];

  mockAppend
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {
      throw new Error('interrupted');
    });
  await expect(apply(group, contours, 0, init, { ...init, height: 40, width: 120 })).rejects.toThrow('interrupted');
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(document.querySelectorAll('defs > symbol, use')).toHaveLength(0);
  expect(members(selected())).toEqual(expect.arrayContaining([image, node('a')]));
  expect(mockBox(image)).toEqual({ height: 20, width: 20, x: 80, y: 40 });
  expect(mockBox(node('a'))).toEqual({ height: 20, width: 20, x: 40, y: 40 });
  await apply(selected(), contours, 0, init, init);
  expect(members(selected())).toHaveLength(6);
  expect(undoManager.getUndoStackSize()).toBe(1);
});

it.each(['selection', 'canvas', 'generation', 'root', 'null paste'])('rolls back after a %s change', async (reason) => {
  const element = selected();

  if (reason === 'null paste') jest.mocked(pasteElements).mockResolvedValueOnce(null);

  const result = apply(element, [contour(100, 200), contour(300, 300)], 0, dimension, dimension);

  if (reason === 'selection') selectionManager.selectOnly([node('b')]);

  if (reason === 'canvas') mockCanvasId = 'back';

  if (reason === 'generation') notifyDocumentReplaced();

  if (reason === 'root') setScene();

  await expect(result).rejects.toThrow();
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(mockBox(element)).toEqual({ height: 20, width: 20, x: 40, y: 40 });
  expect(document.querySelectorAll('#Cut > rect')).toHaveLength(1);

  if (reason === 'selection') expect(selected()).toBe(node('b'));

  if (reason === 'root') expect(selected()).toBe(node('a'));
});

it.each([0, -10, Number.NaN, Infinity])('rejects width %s before mutating any artwork', async (width) => {
  const before = document.body.innerHTML;

  await expect(apply(selected(), [contour(100, 200)], 0, dimension, { ...dimension, width })).rejects.toThrow();
  expect(document.body.innerHTML).toBe(before);
  expect(undoManager.getUndoStackSize()).toBe(0);
});
