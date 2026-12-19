import { annotateLayerDpmm } from '@core/app/actions/beambox/export/annotateLayerDpmm';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { rememberLayerPosition, returnToLayer } from '@core/app/svgedit/selection/originalLayer';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import storage from '@core/implementations/storage';

const mockSelected = jest.fn();
const mockGetLayer = jest.fn();
const mockCanvas = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => mockCanvas(),
  getAllLayers: () => Array.from(document.querySelectorAll('#svgcontent > g'), (group) => ({ getGroup: () => group })),
  getLayerByName: () => ({ getDisplayName: () => 'Badge', getGroup: () => mockGetLayer() }),
  getLayerElementByName: () => mockGetLayer(),
  getSelectedLayers: () => mockSelected(),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () =>
  jest.requireActual('@core/helpers/layer/layer-config-helper'),
);
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: () => ({ elem: mockGetLayer(), title: 'Badge' }),
}));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));

const mockBrowser = jest.fn();
const mockHistory = jest.fn();
const mockRecent = jest.fn();

jest.unmock('@core/app/stores/storageStore');
jest.mock('@core/helpers/materials/isMaterialBrowserActive', () => ({ isMaterialBrowserActive: () => mockBrowser() }));
jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/initState', () => jest.fn());
jest.mock('@core/app/stores/materialStore', () => ({
  useMaterialStore: { getState: () => ({ pushRecent: mockRecent }) },
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (batch: unknown) => mockHistory(batch),
  getLastCommand: () => mockHistory.mock.calls.at(-1)?.[0],
}));
jest.mock('@core/app/svgedit/history/utils', () => ({ undo: jest.fn() }));

import { getTableSetting } from '../TableSetting';

import { applySample } from './apply';
import { readLibrary, saveSample, stillSaved, validName } from './library';
import { captureOrigin, publishGrid, targetFor, useSampleGrids } from './session';

const makeLayer = (content: string) => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  // Beam creates this non-drawing filter on every layer, including the frame and tick labels.
  layer.innerHTML = '<title>Badge</title><filter id="filter#333"><feColorMatrix type="matrix"/></filter>' + content;
  layer.setAttribute('data-dpi', 'medium');
  document.getElementById('svgcontent')!.append(layer);

  return layer;
};

const setup = (width = 3, height = 2, repeat = false, operation: 'cut' | 'engrave' = 'cut') => {
  const origin = captureOrigin()!;
  const frame = makeLayer('<rect/>');
  const info = makeLayer('<text>Label</text>'.repeat(width + height + 2));
  const table = getTableSetting('fbm1');

  if (repeat) {
    table.repeat!.selected = 1;
    table.speed.selected = 2;
  }

  const svgInfos = Array.from({ length: width * height }, (_, index) => ({
    name: 'sample',
    repeat: 1 + (index % width),
    speed: 30 + (index % width),
    strength: 20 + Math.floor(index / width),
  }));
  const blocks = svgInfos.map(({ repeat: passes, speed, strength }) => {
    const layer = makeLayer('<rect/>');

    layer.setAttribute('data-strength', String(strength));
    layer.setAttribute(repeat ? 'data-repeat' : 'data-speed', String(repeat ? passes : speed));

    return { layer, rect: layer.querySelector('rect')! };
  });

  // JSDOM has no SVG layout. Feed the real geometry guard identity matrices and mutable bounds.
  Object.assign(origin.root, { getScreenCTM: () => ({ inverse: () => ({ multiply: (other: unknown) => other }) }) });
  origin.root.querySelectorAll('rect,text').forEach((item) => {
    Object.assign(item, {
      getBBox: () => ({ height: 10, width: 10, x: Number(item.getAttribute('x')), y: 30 }),
      getScreenCTM: () => ({ a: item.hasAttribute('transform') ? -1 : 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    });
  });

  const publish = () => publishGrid(origin, { blocks, frame, info, svgInfos }, width, table, operation);

  return { blocks, frame, info, publish };
};

const getGrid = () => useSampleGrids.getState().c0;

beforeEach(() => {
  jest.clearAllMocks();
  mockBrowser.mockReturnValue(false);
  storage.clearAll().set('presets', []);
  window.svgedit.transformlist = { getTransformList: jest.fn(), removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  useDocumentStore.setState({ 'enable-diode': false, rotary_mode: false, workarea: 'fbm1' });
  document.body.innerHTML = '<svg id="svgcontent"></svg>';
  mockSelected.mockReturnValue(['Badge']);
  mockGetLayer.mockReturnValue(makeLayer('<rect fill="none" stroke="#000" />'));
  mockCanvas.mockReturnValue('c0');
  jest.spyOn(window, 'getComputedStyle').mockImplementation(
    (node) =>
      ({
        display: 'inline',
        fill: node.getAttribute('fill') ?? 'none',
        fillOpacity: node.getAttribute('fill-opacity') ?? '1',
        opacity: '1',
        stroke: node.getAttribute('stroke') ?? 'none',
        strokeOpacity: '1',
        strokeWidth: '1px',
        visibility: 'visible',
      }) as CSSStyleDeclaration,
  );
});

afterEach(() => {
  jest.restoreAllMocks();
});

test.each([
  [1, 1],
  [3, 2],
  [2, 3],
  [20, 20],
])('reads each cell in a %i × %i grid including static pass count', (width, height) => {
  const { publish } = setup(width, height);

  expect(getGrid()).toBeUndefined();
  expect(publish()).toBe(true);
  expect(getGrid().isCurrent()).toBe(true);
  expect(getGrid().cells).toHaveLength(width * height);
  getGrid().cells.forEach(({ values }, index) => {
    expect(values).toMatchObject({ power: 20 + Math.floor(index / width), repeat: 1, speed: 30 + (index % width) });
  });
});

test('uses passes on X and reads the actual static speed, then retires the old comparison', () => {
  setup().publish();

  const first = getGrid();
  const second = setup(3, 2, true);

  expect(first.isCurrent()).toBe(true);
  expect(second.publish()).toBe(true);
  expect(first.isCurrent()).toBe(false);
  expect(getGrid().x).toBe('repeat');
  expect(getGrid().cells[5].values).toMatchObject({ power: 21, repeat: 3, speed: 20 });
});

test('allows moving the entire table but rejects local shifts, reflection and changed labels', () => {
  const { blocks, info, publish } = setup();

  publish();
  document.querySelectorAll('rect,text').forEach((node) => node.setAttribute('x', '90'));
  expect(getGrid().isCurrent()).toBe(true);
  blocks[0].rect.setAttribute('x', '91');
  expect(getGrid().isCurrent()).toBe(false);
  blocks[0].rect.setAttribute('x', '90');
  blocks[0].rect.setAttribute('transform', 'scale(-1,1)');
  expect(getGrid().isCurrent()).toBe(false);
  blocks[0].rect.removeAttribute('transform');
  expect(getGrid().isCurrent()).toBe(true);
  info.querySelector('text')!.textContent = 'changed';
  expect(getGrid().isCurrent()).toBe(false);
});

test('pauses on a different canvas, rejects changed layers, and releases on document replacement', () => {
  const { blocks, frame, publish } = setup();

  publish();

  const grid = getGrid();

  mockCanvas.mockReturnValue('c1');
  expect(grid.isCurrent()).toBe(false);
  mockCanvas.mockReturnValue('c0');
  frame.remove();
  expect(captureOrigin()!.previous).toBe(false);
  expect(grid.isCurrent()).toBe(false);
  document.getElementById('svgcontent')!.append(frame);
  expect(captureOrigin()!.previous).toBe(true);
  expect(grid.isCurrent()).toBe(true);
  blocks[0].layer.setAttribute('data-strength', '80');
  expect(grid.isCurrent()).toBe(false);
  notifyDocumentReplaced();
  expect(getGrid()).toBeUndefined();
});

test('a mismatched axis cannot be published and rotary cannot start a session', () => {
  const { blocks, publish } = setup();

  blocks[0].layer.setAttribute('data-speed', '99');
  expect(publish()).toBe(false);
  useDocumentStore.setState({ rotary_mode: true });
  expect(captureOrigin()).toBeNull();
});

test('follows the original group across selection changes but never a locked or same-name replacement', () => {
  setup().publish();

  const grid = getGrid();
  const original = grid.target!.group;
  const values = grid.cells[0].values;

  mockSelected.mockReturnValue(['Other']);
  expect(targetFor(grid, values)?.group).toBe(original);
  original.setAttribute('data-lock', 'true');
  expect(targetFor(grid, values)).toBeNull();
  original.removeAttribute('data-lock');
  mockGetLayer.mockReturnValue(makeLayer('<rect fill="none" stroke="#000"/>'));
  expect(targetFor(grid, values)).toBeNull();
});

test('mixed artwork, empty layers, generated samples and multiple selection are save-only', () => {
  const { blocks, publish } = setup();

  publish();

  const grid = getGrid();
  const values = grid.cells[0].values;

  grid.target!.group.querySelector('rect')!.setAttribute('fill', '#000');
  expect(targetFor(grid, values)).toBeNull();
  grid.target!.group.querySelector('rect')!.remove();
  expect(targetFor(grid, values)).toBeNull();
  mockGetLayer.mockReturnValue(blocks[0].layer);
  expect(captureOrigin()!.target).toBeNull();
  mockSelected.mockReturnValue(['a', 'b']);
  expect(captureOrigin()!.target).toBeNull();
});

const save = (name = 'Maple', expected = readLibrary()) =>
  saveSample(expected, getGrid(), getGrid().cells[5].values, name);

test.each(['', '   ', 'a'.repeat(41), 'a\u200Bb', 'a\nb'])('rejects invalid preset name %p', (name) => {
  expect(validName(name)).toBe(false);
});

const setupLibrary = (browser: boolean) => {
  mockBrowser.mockReturnValue(browser);
  storage.set('materials', {
    disabledPresetIds: [],
    migratedFromPresets: true,
    pinnedVariantIds: [],
    presetOverrides: {},
    userMaterials: [],
    userPresets: [],
    userVariants: [],
    version: 1,
  });
  setup().publish();
};

test.each([false, true])('rejects equivalent Unicode sample names (browser %p)', async (browser) => {
  setupLibrary(browser);
  expect(await save('Café'.normalize('NFD'))).toMatchObject({ name: 'Café' });
  expect(await save('Café')).toBe('conflict');
  expect(await save('Café'.normalize('NFD'))).toBe('conflict');
});

test.each([false, true])('keeps a saved preset through apply, undo and redo (browser %p)', async (browser) => {
  setupLibrary(browser);

  const grid = getGrid();
  const original = grid.target!.group;
  const before = original.outerHTML;
  const result = await save();

  expect(original.outerHTML).toBe(before);
  expect(mockHistory).not.toHaveBeenCalled();
  expect(result).toMatchObject({ name: 'Maple' });

  if (typeof result === 'string') throw new Error(result);

  expect(stillSaved(result)).toBe(true);
  expect(storage.get('presets')).toHaveLength(browser ? 0 : 1);
  expect(storage.get('materials')!.userMaterials).toHaveLength(browser ? 1 : 0);

  if (browser) {
    expect(result.material?.settings).toEqual({ fbm1: { 15: { ...result.values, dpi: 'medium' } } });
  } else {
    expect(storage.get('presets')[0]).not.toHaveProperty('dpi');
  }

  expect(await save()).toBe('conflict');

  const applied = applySample(grid, result);

  if (typeof applied === 'string') throw new Error(applied);

  expect(applied.name).toBe('Badge');
  expect(applied.canUndo()).toBe(true);
  expect(mockHistory).toHaveBeenCalledTimes(1);
  expect(mockRecent).toHaveBeenCalledTimes(browser ? 1 : 0);
  expect(original.getAttribute('data-strength')).toBe('21');
  expect(original.getAttribute('data-configName')).toBe('Maple');
  expect(original.getAttribute('data-presetId')).toBe(result.material?.id ?? null);

  const batch = mockHistory.mock.calls[0][0];

  batch.unapply();
  expect(original.outerHTML).toBe(before);
  batch.apply();
  expect(original.getAttribute('data-speed')).toBe('32');
  expect(stillSaved(result)).toBe(true);
  expect(grid.isCurrent()).toBe(true);
  mockHistory({});
  expect(applied.canUndo()).toBe(false);
});

test('rejects concurrent, hidden and refused writes and will not re-create a deleted preset', async () => {
  setup().publish();

  const earlier = readLibrary();

  storage.set('presets', [{ hide: true, name: 'Hidden' }, { key: 'Reserved' }]);
  expect(await save('Maple', earlier)).toBe('library_changed');
  expect(await save('Reserved')).toBe('conflict');
  expect(await save('Hidden')).toBe('conflict');
  jest.spyOn(storage, 'set').mockImplementationOnce(() => {
    throw new Error('Quota');
  });
  expect(await save()).toBe('save_failed');
  expect(storage.get('presets')).toHaveLength(2);

  const result = await save();

  if (typeof result === 'string') throw new Error(result);

  storage.set('presets', []);
  expect(applySample(getGrid(), result)).toBe('preset_changed');
  expect(mockHistory).not.toHaveBeenCalled();
  expect(storage.get('presets')).toHaveLength(0);
});

test('rolls a partial layer write back without committing history or deleting the saved preset', async () => {
  setup().publish();

  const grid = getGrid();
  const layer = grid.target!.group;
  const html = layer.outerHTML;
  const result = await save();

  if (typeof result === 'string') throw new Error(result);

  const setAttribute = layer.setAttribute.bind(layer);

  jest.spyOn(layer, 'setAttribute').mockImplementation((key, value) => {
    if (key === 'data-strength') throw new Error('write failed');

    setAttribute(key, value);
  });
  expect(applySample(grid, result)).toBe('apply_failed');
  expect(layer.outerHTML).toBe(html);
  expect(mockHistory).not.toHaveBeenCalled();
  expect(stillSaved(result)).toBe(true);
});

test('definition nodes and hover-only styling leave the comparison and destination valid', () => {
  const { blocks, publish } = setup();

  expect(publish()).toBe(true);

  const grid = getGrid();
  const original = grid.target!.group;

  for (const layer of [original, blocks[0].layer]) {
    layer.setAttribute('opacity', '1');
    layer.style.cursor = 'move';
    layer.querySelector('rect')!.style.pointerEvents = 'inherit';
    layer.querySelector('filter')!.remove();
  }

  expect(grid.isCurrent()).toBe(true);
  expect(targetFor(grid, grid.cells[0].values)?.group).toBe(original);
  blocks[0].layer.append(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
  expect(grid.isCurrent()).toBe(false);
});

test('a filled Beam rectangle with an outline is engraving, a separate outline makes the artwork mixed', () => {
  const filled = '<rect fill="#333333" fill-opacity="1" stroke="#333333" />';

  mockGetLayer.mockReturnValue(makeLayer(filled));
  setup(3, 2, false, 'engrave').publish();

  const grid = getGrid();

  expect(targetFor(grid, grid.cells[0].values)?.group).toBe(mockGetLayer());
  setup().publish();
  expect(getGrid().target).toBeNull();
  mockGetLayer.mockReturnValue(makeLayer(filled + '<rect fill="none" stroke="#333333"/>'));
  setup(3, 2, false, 'engrave').publish();
  expect(getGrid().target).toBeNull();
});

test.each(['resize', 'replace', 'edit text', 'transform group'])(
  'blocks a %s inside the original artwork after saving',
  async (edit) => {
    const original = makeLayer(
      '<g><rect fill="none" stroke="#333" width="100"/><text fill="none" stroke="#333">A</text></g>',
    );

    mockGetLayer.mockReturnValue(original);
    setup().publish();

    const grid = getGrid();
    const rect = original.querySelector('rect')!;
    const saved = await save();

    if (typeof saved === 'string') throw new Error(saved);

    expect(targetFor(grid, saved.values)?.group).toBe(original);

    if (edit === 'resize') rect.setAttribute('width', '110');

    if (edit === 'replace') rect.replaceWith(rect.cloneNode(true));

    if (edit === 'edit text') original.querySelector('text')!.textContent = 'B';

    if (edit === 'transform group') original.querySelector('g')!.setAttribute('transform', 'translate(1 1)');

    expect(applySample(grid, saved)).toBe('target_changed');
    expect(mockHistory).not.toHaveBeenCalled();
    expect(stillSaved(saved)).toBe(true);
  },
);

test('preparing a job leaves the sample available for saving and applying', async () => {
  setup().publish();

  const grid = getGrid();

  annotateLayerDpmm(null);
  expect(grid.cells[5].layer.hasAttribute('data-dpmm')).toBe(true);
  expect(grid.target!.group.hasAttribute('data-dpmm')).toBe(true);

  const saved = await save();

  if (typeof saved === 'string') throw new Error(saved);

  expect(applySample(grid, saved)).toMatchObject({ name: 'Badge' });
});

test.each(['data-dpi', 'data-strength', 'data-speed'])(
  'changing %s after job preparation still invalidates the affected layer',
  (attribute) => {
    setup().publish();

    const grid = getGrid();
    const value = attribute === 'data-dpi' ? 'high' : '75';

    annotateLayerDpmm(null);
    grid.target!.group.setAttribute(attribute, value);
    expect(targetFor(grid, grid.cells[0].values)).toBeNull();
    expect(grid.isCurrent()).toBe(true);
    grid.cells[0].layer.setAttribute(attribute, value);
    expect(grid.isCurrent()).toBe(false);
  },
);

test('switching a sample to dashed cutting invalidates it even with identical bounds', async () => {
  setup().publish();

  const rect = getGrid().cells[5].rect;

  rect.setAttribute('stroke-dasharray', '20 10');
  expect(await save()).toBe('stale');
  expect(storage.get('presets')).toHaveLength(0);
  rect.removeAttribute('stroke-dasharray');
  expect(getGrid().isCurrent()).toBe(true);
});

test('returning artwork from a temporary selection keeps an unchanged target eligible', () => {
  setup().publish();

  const grid = getGrid();
  const original = grid.target!.group;
  const rect = original.querySelector('rect')!;
  const temporary = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  rememberLayerPosition(rect);
  temporary.append(rect);
  expect(targetFor(grid, grid.cells[0].values)).toBeNull();
  returnToLayer(rect);
  expect(rect).toHaveAttribute('data-original-layer', 'Badge');
  expect(targetFor(grid, grid.cells[0].values)?.group).toBe(original);
});

test('a locked object from a group cannot receive a test preset', () => {
  mockGetLayer.mockReturnValue(makeLayer('<g class="lock"><path d="M0 0H10" stroke="#000"/></g>'));
  setup().publish();
  expect(getGrid().target).toBeNull();
});

test('a CSS clipped original is not a complete sample destination', () => {
  mockGetLayer.mockReturnValue(makeLayer('<rect style="clip-path:url(#crop)" stroke="#000"/>'));
  setup().publish();
  expect(getGrid().target).toBeNull();
});

test('a layer containing only an empty text placeholder cannot receive settings', () => {
  mockGetLayer.mockReturnValue(makeLayer('<text stroke="#000">   </text>'));
  setup().publish();
  expect(getGrid().target).toBeNull();
});

test('a mask added to one imported swatch invalidates its saved parameters', async () => {
  const { blocks, publish } = setup();

  publish();
  blocks[0].rect.setAttribute('mask', 'url(#cutout)');
  expect(await save()).toBe('stale');
  expect(storage.get('presets')).toHaveLength(0);
});

test('hiding part of a label without changing its text invalidates the comparison', () => {
  const { info, publish } = setup();
  const label = info.querySelector('text')!;

  label.innerHTML = '<tspan>20</tspan><tspan>0</tspan>';
  publish();
  label.lastElementChild!.setAttribute('visibility', 'hidden');
  expect(getGrid().isCurrent()).toBe(false);
});

test('a corrupted library after saving cannot crash Apply or update the destination', async () => {
  setup().publish();

  const result = await save();

  if (typeof result === 'string') throw new Error(result);

  storage.set('presets', {} as never);
  expect(applySample(getGrid(), result)).toBe('preset_changed');
  expect(mockHistory).not.toHaveBeenCalled();
});

test('the workarea clip still allows applying settings to an otherwise eligible layer', () => {
  const original = mockGetLayer();

  original.classList.add('layer');
  original.setAttribute('clip-path', 'url(#scene_mask)');
  setup().publish();
  expect(getGrid().target?.group).toBe(original);
});
