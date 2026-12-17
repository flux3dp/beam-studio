import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { SVGPathData as SVG } from 'svg-pathdata';

import { captureArtwork } from '@core/app/components/dialogs/MaterialTestGeneratorPanel/samples/geometry';
import { canSwitchCanvas, getAddCanvasBlocker } from '@core/app/svgedit/canvases/canvasManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';

import { ContourError, inspect } from './Inspect/geometry';
import { prepareRepair } from './Inspect/repair';
import { designOriginal } from './output';
import { mapped, type Scene, type Source } from './scene';

jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({
  canSwitchCanvas: jest.fn(),
  getAddCanvasBlocker: jest.fn(),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  checkVector: jest.fn(),
  getActiveCanvasId: jest.fn(),
  getCanvasLayers: () => Array.from(document.querySelectorAll('g.layer'), (group) => ({ getGroup: () => group })),
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/text/curve/model', () => ({ matrixToCanvas: jest.fn() }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/helpers/layer/layer-helper', () => ({}));
jest.mock('@core/helpers/layer/check-cut-layer-fill', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({}));

const mockChanged = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGCanvas: () => ({ call: mockChanged, handleGenerateSensorArea: jest.fn() }),
}));

const outline = 'M5 5H20V12H5Z';
const matrix = (x = 0) =>
  ({
    inverse: () => ({ scale: (unit: number) => ({ a: unit, b: 0, c: 0, d: unit, e: -x, f: 0 }) }),
  }) as unknown as DOMMatrix;

beforeEach(() => {
  jest.clearAllMocks();
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  undoManager.resetUndoStack();
  jest.mocked(canSwitchCanvas).mockReturnValue(true);
  jest.mocked(getAddCanvasBlocker).mockReturnValue(null);
  jest.mocked(layerManager.getActiveCanvasId).mockReturnValue('sheet');
  jest.mocked(matrixToCanvas).mockReturnValue(matrix());
  document.body.innerHTML = `<svg id="svgcontent"><g class="layer" data-recipe-kit="assembly"><title>Cut</title>
    <g transform="translate(15 0)"><path id="a" d="M0 0H10" />
      <rect id="b" x="7" width="20" height="30" transform="scale(3)" stroke="red" data-recipe-cut="2"
        style="stroke-width:0.1" data-corner-radius="2"><title>Panel</title></rect><path id="c" d="M5 0H15" />
      <path id="other" d="M0 0H20" /></g></g></svg>`;
});

function snapshot(group = document.querySelector<SVGGElement>('g.layer')!) {
  const cuts = Array.from(
    group.querySelectorAll<SVGGraphicsElement>('path,rect'),
    (element) =>
      ({
        d: new SVG(element.getAttribute('d') || 'M0 0H20').toAbs().normalizeHVZ(false).scale(0.1).round(1e6).encode(),
        element,
        group,
        id: element.id,
        layer: 'Cut',
      }) as Source,
  );

  return { bed: { height: 375, width: 600 }, canvas: 'sheet', current: captureArtwork(group), cuts } as Scene;
}

it('edits adjacent items in place in reverse order, retaining the group, title, identity and kit references', () => {
  const scene = snapshot();
  const before = document.body.innerHTML;
  const rect = document.getElementById('b')!;
  const parent = rect.parentElement!;
  const other = document.getElementById('other')!;

  jest.mocked(matrixToCanvas).mockReturnValue(matrix(15));

  const changes: Record<string, string> = { c: '' };

  changes.b = outline;
  changes.a = outline;
  expect(designOriginal(scene, changes)).toBe(true);
  expect(jest.mocked(matrixToCanvas)).toHaveBeenCalledWith(parent);

  const next = document.getElementById('b')!;

  expect(Array.from(parent.children, (child) => child.id)).toEqual(['a', 'b', 'other']);
  expect(next.localName).toBe('path');
  expect(next.getAttribute('d')).toMatch(/^M35 50L185 50/);
  expect(next.getAttribute('stroke')).toBe('red');
  expect(next.getAttribute('stroke-width')).toBe('1');
  expect(next.matches('[width],[transform],[data-corner-radius]')).toBe(false);
  expect(next.textContent).toBe('Panel');
  expect(next.getAttribute('data-recipe-cut')).toBe('2');
  expect(document.getElementById('other')).toBe(other);
  expect(mockChanged).toHaveBeenCalledTimes(1);
  expect(undoManager.getUndoStackSize()).toBe(1);

  const after = document.body.innerHTML;

  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
  expect(document.getElementById('b')).toBe(rect);
  expect(scene.current()).toBe(true);
  expect(undoManager.redo()).toBe(true);
  expect(document.body.innerHTML).toBe(after);
  expect(document.getElementById('b')).toBe(next);
});

it.each([
  'stale',
  'locked',
  'other canvas',
  'alignment',
  'group lock',
  'reference',
  'tabs',
  'unknown ID',
  'bad path',
  'outside',
  'singular',
  'empty',
  'throw',
])('leaves the drawing and history alone on %s', (reason) => {
  const b = document.getElementById('b')!;

  if (reason === 'group lock') b.parentElement!.setAttribute('data-lock', 'true');

  if (reason === 'reference') b.parentElement!.insertAdjacentHTML('beforeend', '<use href="#b"/>');

  if (reason === 'tabs') b.setAttribute('data-tabs', '[]');

  const scene = snapshot();
  const changes: Record<string, string> = { a: '', b: outline };

  if (reason === 'stale') b.setAttribute('width', '19');

  if (reason === 'locked') jest.mocked(canSwitchCanvas).mockReturnValue(false);

  if (reason === 'other canvas') jest.mocked(layerManager.getActiveCanvasId).mockReturnValue('other');

  if (reason === 'alignment') jest.mocked(getAddCanvasBlocker).mockReturnValue('print-and-cut');

  if (reason === 'unknown ID') changes.missing = outline;

  if (reason === 'bad path') changes.b = 'M30 30L';

  if (reason === 'outside') changes.b = 'M0 0L610 10';

  if (reason === 'singular') jest.mocked(matrixToCanvas).mockReturnValue(matrix(Number.NaN));

  if (reason === 'throw') {
    jest.spyOn(b, 'replaceWith').mockImplementationOnce(() => {
      throw new Error('DOM failure');
    });
  }

  const before = document.body.innerHTML;

  expect(designOriginal(scene, reason === 'empty' ? {} : changes)).toBe(false);
  expect(document.body.innerHTML).toBe(before);
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(mockChanged).not.toHaveBeenCalled();
});

it.each([
  ['christmas-countdown-house', 'beamo-ii', 0],
  ['acrylic-monstera-plant', 'beamo-ii', 1],
  ['jigsaw-coaster-set', 'beambox-ii', 0],
  ['wall-spice-rack', 'beambox-ii', 0],
] as const)('round trips edits on %s without touching other sheets', (name, model, sheet) => {
  const file = join(__dirname, '../../../assets/assets/project-templates', name, model + '.bvg.gz');
  const root = new DOMParser().parseFromString(
    gunzipSync(readFileSync(file)).toString(),
    'image/svg+xml',
  ).documentElement;

  document.body.replaceChildren(document.importNode(root, true));

  const group = Array.from(document.querySelectorAll<SVGGElement>('g.layer')).filter((layer) =>
    layer.querySelector('title')?.textContent?.startsWith('Cut'),
  )[sheet];
  const scene = snapshot(group);
  const before = document.body.innerHTML;
  let changes: Record<string, string>;

  if (model === 'beamo-ii') {
    try {
      changes = prepareRepair(scene.cuts, inspect(scene.cuts))!.changes;
    } catch (error) {
      if (!(error instanceof ContourError)) throw error;

      changes = prepareRepair(scene.cuts, error)!.changes;
    }
  } else {
    const first = scene.cuts[0];

    changes = { [first.id]: new SVG(first.d).translate(0.01, 0).encode() };
  }

  expect(designOriginal(scene, changes)).toBe(true);
  expect(document.body.innerHTML).not.toBe(before);
  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
});

it('retains the same endpoint through repeated mm-to-canvas conversions of a single cut', () => {
  const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrix;
  let d = 'M885.1 1268.6L412.7 2014.5';

  for (let n = 0; n < 5; n++) {
    const mm = mapped(d, identity, 0.1);

    expect(mm).toBe('M88.51 126.86L41.27 201.45');
    d = mapped(mm, identity, 10);
  }
  expect(d).toBe('M885.1 1268.6L412.7 2014.5');
});
