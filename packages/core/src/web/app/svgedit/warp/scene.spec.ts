import { SVGPathData } from 'svg-pathdata';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';

import setElementsColor from '@core/helpers/color/setElementsColor';
import { symbolDisplayStyle } from '@core/helpers/symbol-helper/symbolDisplayStyle';

import { renderBitmap } from './bitmap';
import { commit } from './commit';
import { bake, prepareScene, renderImages } from './scene';
import { createField, grid, shearGrid } from './utils/field';

jest.mock('./outlineText', () => ({ outlineText: jest.fn(async () => 'M5 5h10v5z') }));
jest.mock('./bitmap', () => ({ renderBitmap: jest.fn() }));
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: jest.fn(),
  multiSelect: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (el: Element) => ({ elem: el.closest('.layer') }),
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => ({ mode: 'Draw' }) } }));

jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb) =>
    cb({
      Canvas: {
        call: jest.fn(),
        getNextId: jest.fn(() => 'svg_' + Math.random()),
        handleGenerateSensorArea: jest.fn(),
      },
    }),
  getSVGEdit: () => window.svgedit,
}));

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
});

const load = (body: string) => {
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer"><title>A</title>' + body + '<circle id="after"/></g></svg>';

  const root = document.querySelector<SVGElement>('#object')!;

  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([root]);

  return root;
};

test('one shear command replaces geometry and restores the complete original with undo', async () => {
  const root = load(
    '<g id="object"><rect width="20" height="10" fill="none" stroke="red"/><path data-vertex-corners="metadata" d="M1 2L4 7"/></g>',
  );
  const before = document.body.innerHTML;
  const scene = await prepareScene(root);

  bake(scene, createField(shearGrid(scene.box, 45, 0)), new Map());
  expect(document.body.innerHTML).toBe(before);
  commit(scene, undoManager.getRevision());

  const after = document.body.innerHTML;

  expect(document.querySelector('#object')!.children).toHaveLength(2);
  expect(document.querySelectorAll('#object path')).toHaveLength(2);
  expect(after).not.toContain('data-vertex-corners');
  expect(after).toContain('stroke="red"');
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
  expect(undoManager.redo()).toBe(true);
  expect(document.body.innerHTML).toBe(after);
});

test.each([2, 4] as const)('preserves a closed dashed contour with %i points per side', async (side) => {
  const root = load(
    '<path id="object" fill="none" stroke="red" stroke-dasharray="8 3 2 3" stroke-dashoffset="-2" pathLength="100" d="M0 0H100V60H0Z"/>',
  );
  const scene = await prepareScene(root);
  const points = grid(scene.box, side);

  points[0].x += 3;
  bake(scene, createField(points), new Map());
  commit(scene, undoManager.getRevision());

  const path = document.querySelector('#object')!;
  const d = path.getAttribute('d')!;

  expect(d.match(/M/g)).toHaveLength(1);
  expect(d).toMatch(/^M3 0.*Z$/);
  expect(path.getAttribute('stroke-dasharray')).toBe('8 3 2 3');
  expect(path.getAttribute('stroke-dashoffset')).toBe('-2');
  expect(path.getAttribute('pathLength')).toBe('100');
  expect(undoManager.undo()).toBe(true);
  expect(document.querySelector('#object')).toBe(root);
  expect(undoManager.redo()).toBe(true);
  expect(document.querySelector('#object')).toBe(path);
});

test('warps a shared bitmap in placement coordinates without changing the other use or its source', async () => {
  const root = load(
    '<use id="object" data-bitmap="1" x="21" y="16" width="120" height="40" href="#photo" data-threshold="76"/>' +
      '<use id="sibling" data-bitmap="1" x="61" y="90" width="60" height="20" href="#photo"/>',
  );

  document.body.insertAdjacentHTML(
    'afterbegin',
    '<svg id="svg_defs"><defs><symbol id="photo" data-bitmap="1"><image width="1" height="1" href="display"/></symbol></defs></svg>',
  );

  const pixels = document.querySelector('#photo image')!;

  pixels.setAttribute('origImage', 'original');

  const before = document.body.innerHTML;
  const scene = await prepareScene(root);
  const leaf = scene.leaves[0];

  expect(scene.box).toEqual({ height: 40, width: 120, x: 21, y: 16 });
  expect(leaf.image).toMatchObject({ display: 'display', source: 'original', threshold: 76 });
  expect(document.body.innerHTML).toBe(before);
  bake(
    scene,
    createField(shearGrid(scene.box, 15, 0)),
    new Map([[leaf, { box: scene.box, display: 'new-display', pixels: 4800, source: 'new-source' }]]),
  );
  commit(scene, undoManager.getRevision());
  expect(document.querySelector('image#object')?.getAttribute('origImage')).toBe('new-source');
  expect(document.querySelector('use#sibling')?.getAttribute('href')).toBe('#photo');
  expect(pixels.getAttribute('origImage')).toBe('original');
  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
  expect(undoManager.redo()).toBe(true);
  expect(document.querySelector('image#object')?.getAttribute('origImage')).toBe('new-source');
});

test('source and processed pixels change together; input comes from origImage', async () => {
  const root = load(
    '<image id="object" width="10" height="20" origImage="colour" href="threshold" data-threshold="81"/>',
  );

  root.setAttribute('origImage', 'colour');

  const before = root.outerHTML;
  const scene = await prepareScene(root);
  const points = shearGrid(scene.box, 15, 0);

  jest.mocked(renderBitmap).mockResolvedValue({
    box: { height: 20, width: 16, x: -3, y: 0 },
    display: 'new-display',
    pixels: 320,
    source: 'new-source',
  });

  const images = await renderImages(scene, points, new AbortController().signal, jest.fn());

  expect(jest.mocked(renderBitmap).mock.calls[0][0].image).toMatchObject({
    display: 'threshold',
    source: 'colour',
    threshold: 81,
  });
  bake(scene, createField(points), images);
  commit(scene, undoManager.getRevision());

  const img = document.querySelector('#object')!;

  expect(img.getAttribute('origImage')).toBe('new-source');
  expect(img.getAttributeNS('http://www.w3.org/1999/xlink', 'href')).toBe('new-display');
  expect(img.getAttribute('x')).toBe('-3');
  expect(undoManager.undo()).toBe(true);
  expect(document.querySelector('#object')!.outerHTML).toBe(before);
  expect(undoManager.redo()).toBe(true);
  expect(document.querySelector('#object')).toBe(img);
});

test.each(['data-np="1"', 'data-stl="x"', 'data-lock="true"', 'clip-path="url(#cut)"', 'data-vt-type="2"'])(
  'rejects whole group containing %s',
  async (attr) => {
    const root = load('<g id="object"><rect width="10" height="10"/><path ' + attr + ' d="M0 0L10 10"/></g>');

    await expect(prepareScene(root)).rejects.toThrow();
    expect(undoManager.getUndoStackSize()).toBe(0);
  },
);

test.each(['data-stl-depth', 'data-stl-point-cloud'])(
  'protects the generated photo source marked %s',
  async (marker) => {
    const root = load(`<image id="object" origImage="source" width="10" height="10" ${marker}="1"/>`);

    await expect(prepareScene(root)).rejects.toThrow('Unsupported selection');
    expect(undoManager.getUndoStackSize()).toBe(0);
  },
);

test('one field spans two restored layers, a text outline and two instances with different offsets', async () => {
  document.body.innerHTML =
    '<svg id="svgcontent"><defs><symbol id="symbol"><path id="shared" d="M0 0L10 10"/></symbol></defs><g id="first" class="layer"/><g id="second" class="layer"/><g data-tempgroup="true" id="temp"><use id="u1"/><use id="u2" x="30"/><text font-postscript="A" id="label"><tspan>Hi</tspan></text><rect data-imageborder="true"/></g></svg>';

  const temp = document.querySelector<SVGElement>('#temp')!;
  const [u1, u2, label] = Array.from(temp.children);

  for (const el of [u1, u2, label]) {
    el.setAttribute('data-group-ids', 'outer inner');
    el.setAttribute('data-group-angles', '20 -5');
  }
  for (const use of [u1, u2]) use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#symbol');
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([temp]);
  jest.mocked(selectionManager.clearSelection).mockImplementationOnce(() => {
    document.querySelector('#first')!.append(u1, label);
    document.querySelector('#second')!.append(u2);
    temp.remove();
  });

  const scene = await prepareScene(temp);

  expect(scene.box).toEqual({ height: 10, width: 40, x: 0, y: 0 });

  const points = grid(scene.box, 4);

  points[5].y += 1;
  bake(scene, createField(points), new Map());
  commit(scene, undoManager.getRevision());
  expect(
    scene.templates.map((el) => [el.getAttribute('data-group-ids'), el.getAttribute('data-group-angles')]),
  ).toEqual(Array(3).fill(['outer inner', '20 -5']));
  expect(document.querySelectorAll('.layer path')).toHaveLength(3);
  expect(document.querySelectorAll('#shared')).toHaveLength(1);

  const serialized = new XMLSerializer().serializeToString(document.querySelector('#second')!);
  const reopened = new DOMParser().parseFromString(serialized, 'image/svg+xml');

  expect(reopened.querySelector('path')!.getAttribute('d')).toMatch(/^M30 0L/);
  expect(reopened.querySelector('use, [transform]')).toBeNull();
  expect(undoManager.undo()).toBe(true);
  expect(label.parentElement?.id).toBe('first');
  expect(u2.parentElement?.id).toBe('second');
  expect(undoManager.redo()).toBe(true);
  expect(document.querySelectorAll('.layer path')).toHaveLength(3);
});

test('history change while preparing leaves the original scene intact', async () => {
  const root = load('<rect id="object" width="10" height="10"/>');
  const scene = await prepareScene(root);
  const revision = undoManager.getRevision();

  undoManager.resetUndoStack();
  expect(() => commit(scene, revision)).toThrow('Selection changed');
  expect(document.querySelector('#object')).toBe(root);
});

test('an axis-aligned line has a usable centered mesh and can be sheared', async () => {
  const root = load('<line id="object" x1="20" x2="20" y1="5" y2="55"/>');
  const scene = await prepareScene(root);

  expect(scene.box).toEqual({ height: 50, width: 10, x: 15, y: 5 });
  bake(scene, createField(shearGrid(scene.box, 45, 0)), new Map());

  const commands = new SVGPathData(scene.templates[0].getAttribute('d')!).commands;

  expect(commands).toHaveLength(2);
  expect(commands[0]).toMatchObject({ x: expect.closeTo(-5), y: 5 });
  expect(commands[1]).toMatchObject({ x: expect.closeTo(45), y: 55 });
});

// Attribute sets from the editor's drawing tools and Elements library on the default layer.
test.each([
  ['rect', 'x="26" y="47" width="23" height="18" fill="none" fill-opacity="0"'],
  ['ellipse', 'cx="98" cy="74" rx="11" ry="9" fill="none" fill-opacity="0"'],
  [
    'polygon',
    'cx="149" cy="83" edge="34" orient="x" shape="regularPoly" sides="5" angle_offset=".66" points="171,101 139,111 119,82 141,55 168,63" fill="none" fill-opacity="0"',
  ],
  ['line', 'x1="210" x2="233" y1="101" y2="119" fill="none"'],
  [
    'path',
    'd="M27 11C29 13 30 14 31 12" cursor="" data-segInfo="{}" data-nodeTypes=\'{"0":0,"1":2}\' fill="none" fill-opacity="0"',
  ],
  ['ellipse', 'cx="2000" cy="1875" rx="250" ry="250" data-ratiofixed="true" fill="#333333" fill-opacity="1"'],
])('bakes the editor-created %s with its layer paint', async (tag, attrs) => {
  const root = load(
    '<' +
      tag +
      ' id="object" ' +
      attrs +
      ' stroke="#333333" vector-effect="non-scaling-stroke" style="pointer-events:inherit"/>',
  );
  const scene = await prepareScene(root);

  bake(scene, createField(shearGrid(scene.box, 15, 0)), new Map());

  const path = scene.templates[0];

  expect(path.localName).toBe('path');
  expect(path.getAttribute('d')).toMatch(/^M/);
  expect(path.getAttribute('fill')).toBe(root.getAttribute('fill'));
  expect(path.getAttribute('stroke')).toBe('#333333');
  expect(path.hasAttribute('data-nodeTypes')).toBe(false);
});

test.each([
  {
    color: '#333333',
    filter: 'url(#filter#333333)',
    fullColor: false,
    ink: '',
    source: 'data:image/png;base64,converted',
  },
  { color: '#ab1234', filter: 'url(#filter#ab1234)', fullColor: false, ink: '', source: 'blob:imported' },
  { color: '#000', filter: null, fullColor: false, ink: '', source: 'blob:imported' },
  { color: '#333333', filter: null, fullColor: true, ink: '', source: 'blob:printing' },
  ...['c', 'm', 'y'].map((ink) => ({
    color: '#333333',
    filter: 'url(#printing-color-filter-' + ink + ')',
    fullColor: true,
    ink,
    source: 'blob:printing',
  })),
])(
  'retains the bitmap display state for $source on layer $color (ink "$ink") on Apply and Redo',
  async ({ color, filter, fullColor, ink, source }) => {
    const root = load(
      '<image id="object" style="pointer-events:inherit" width="40" height="40" x="10" y="20" preserveAspectRatio="none" data-ratiofixed="true" data-threshold="254" data-shading="true"/>',
    );

    document.body.insertAdjacentHTML('afterbegin', '<svg id="svg_defs"><defs/></svg>');
    root.parentElement!.setAttribute('data-color', color);
    root.setAttribute('origImage', source);
    root.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'display');

    if (fullColor) {
      root.parentElement!.setAttribute('data-fullcolor', '1');
      root.setAttribute('data-fullcolor', '1');
      root.setAttribute('display-fullcolor', '1');
    }

    if (ink) root.setAttribute('data-color', ink);

    await setElementsColor([root], color, fullColor);

    const scene = await prepareScene(root);
    const leaf = scene.leaves[0];

    expect(leaf.image).toMatchObject({ filter: filter ?? undefined, fullColor, source });
    bake(
      scene,
      createField(shearGrid(scene.box, 15, 0)),
      new Map([[leaf, { box: scene.box, display: 'new-display', pixels: 1600, source: 'new-source' }]]),
    );
    commit(scene, undoManager.getRevision());
    expect(scene.templates[0].getAttribute('filter')).toBe(filter);
    expect(scene.templates[0].getAttribute('origImage')).toBe('new-source');
    expect(undoManager.undo()).toBe(true);
    expect(document.getElementById('object')).toBe(root);
    expect(undoManager.redo()).toBe(true);
    expect(document.getElementById('object')?.getAttribute('filter')).toBe(filter);
  },
);

test.each([
  'filter="url(#custom)"',
  'filter="url(#filter#abcdef)"',
  'filter="url(#printing-color-filter-y)"',
  'mask="url(#mask)"',
  'clip-path="url(#clip)"',
  'style="filter:url(#custom)"',
])('refuses an image with foreign appearance %s in a group', async (attr) => {
  const root = load('<g id="object"><image ' + attr + ' width="10" height="20"/></g>');

  root.parentElement!.setAttribute('data-color', '#333333');
  root.firstElementChild!.setAttribute('origImage', 'source');
  await expect(prepareScene(root)).rejects.toThrow();
});

test.each(['#333333', '#000'])('expands an imported wireframe using its effective stroke %s', async (stroke) => {
  const root = load('<use id="object" data-svg="true" data-ratiofixed="true" data-wireframe="true"/>');

  root.parentElement!.setAttribute('data-color', '#333333');
  root.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#svg_symbol');
  document
    .querySelector('svg')!
    .insertAdjacentHTML(
      'afterbegin',
      '<defs><symbol id="svg_symbol"><defs><style></style></defs><g transform="scale(3.52778)" viewBox="null"><path data-wireframe="true" stroke="' +
        stroke +
        '" fill-opacity="0" fill="none" vector-effect="non-scaling-stroke" d="M10 20L70 60L95 10Z"/></g></symbol></defs>',
    );

  const symbol = document.querySelector('symbol')!;
  const style = symbol.querySelector('style')!;

  style.textContent = symbolDisplayStyle(symbol);

  const scene = await prepareScene(root);

  bake(scene, createField(shearGrid(scene.box, 20, 0)), new Map());

  const path = scene.templates[0].querySelector('path')!;

  expect(path.getAttribute('stroke')).toBe(stroke);
  expect(path.getAttribute('fill')).toBe('none');
  expect(path.getAttribute('stroke-width')).toBe('1');
  style.textContent += ' path { opacity: .25 }';
  await expect(prepareScene(root)).rejects.toThrow();
});

test('a user filter is rejected even if its ID matches the reserved layer tint', async () => {
  const root = load('<image id="object" width="10" height="20" filter="url(#filter#333333)"/>');

  root.parentElement!.setAttribute('data-color', '#333333');
  root.setAttribute('origImage', 'source');
  document
    .querySelector('svg')!
    .insertAdjacentHTML(
      'afterbegin',
      '<defs><filter id="filter#333333"><feGaussianBlur stdDeviation="2"/></filter></defs>',
    );
  await expect(prepareScene(root)).rejects.toThrow('Unsupported appearance');
});

test.each(['filter', 'clip-path', 'mask'])('protects a selected child of a group with inline %s', async (property) => {
  const root = load('<g style="' + property + ':url(#custom)"><path id="object" d="M0 0L10 20"/></g>');

  await expect(prepareScene(root)).rejects.toThrow();
});

test.each([false, true])('validates display filters after expanding shared photos (printing %s)', async (printing) => {
  const use = '<use id="object" data-bitmap="1" width="40" height="30" href="#photo"/>';
  const root = load(printing ? '<g id="object">' + use.replace('id="object"', '') + '</g>' : use);
  const placement = root.querySelector('use') ?? root;

  document.body.insertAdjacentHTML(
    'afterbegin',
    '<svg id="svg_defs"><defs><symbol id="photo" data-bitmap="1"><image href="display"/></symbol></defs></svg>',
  );
  root.parentElement!.setAttribute('data-color', '#FF0000');

  if (printing) {
    root.parentElement!.setAttribute('data-fullcolor', '1');
    placement.setAttribute('data-fullcolor', '1');
    placement.setAttribute('data-color', 'c');
  }

  const filter = printing ? 'url(#printing-color-filter-c)' : 'url(#filter#FF0000)';

  placement.setAttribute('filter', filter);
  expect((await prepareScene(root)).leaves[0].image?.filter).toBe(filter);
  placement.setAttribute('filter', 'url(#custom)');
  await expect(prepareScene(root)).rejects.toThrow('Unsupported appearance');
});

it('uses the rendered pivot when preparing a shape with an explicit transform origin', async () => {
  const root = load('<rect id="object" width="20" height="10" transform="rotate(90)" transform-origin="10 5"/>');
  const matrix = { a: 0, b: 1, c: -1, d: 0, e: 15, f: -5 };

  Object.assign(root.parentElement!, { getScreenCTM: () => ({ inverse: () => ({ multiply: () => matrix }) }) });
  Object.assign(root, { getScreenCTM: () => ({}) });

  const scene = await prepareScene(root);

  expect(scene.box).toEqual({ height: 20, width: 10, x: 5, y: -5 });
});
