import { waitFor } from '@testing-library/react';

import type { IBatchCommand } from '@core/interfaces/IHistory';

const mockAdd = jest.fn();
const mockSelect = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (cmd: IBatchCommand) => mockAdd(cmd),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  selectOnly: (...args: unknown[]) => mockSelect(...args),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () =>
    Array.from(document.querySelectorAll('g.layer'), (node) => ({
      getGroup: () => node,
      isVisible: () => node.getAttribute('display') !== 'none',
    })),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  writeDataLayer: (layer: SVGElement, key: string, value: number) =>
    layer.setAttribute(key === 'power' ? 'data-strength' : key, String(value)),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: () => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    layer.classList.add('layer');
    layer.innerHTML = '<title>Text Path 2</title>';
    document.querySelector('#svgcontent')!.append(layer);

    return { layer };
  },
}));

import { canPickPath, commitCurve, selectGuide } from './commands';
import { arcCurve, makeCurveGroup, measureText, positionCurve, supportsCurve } from './model';
import { linkedPath, observeTextGuides, resolveGuide } from './sync';

let index = 0;
const nextId = () => 'test-' + ++index;

// jest-canvas-mock only provides part of DOMMatrix. This fixture uses identity transforms.
beforeAll(() => {
  Object.assign(DOMMatrix.prototype, {
    inverse() {
      return this;
    },
    multiply() {
      return this;
    },
  });
});

let text: SVGTextElement;
let path: SVGPathElement;

beforeEach(() => {
  jest.clearAllMocks();
  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  document.body.innerHTML = `<svg id="svgcontent">
    <g class="layer" data-strength="40"><title>Text Path</title>
      <text id="label" x="20" y="90" font-size="20"><tspan>Beam</tspan></text>
      <circle/>
    </g>
    <g class="layer" data-strength="15"><title>Source</title><path id="source" fill="none" stroke="green" d="M0 0 H300"/></g>
  </svg>`;
  text = document.querySelector('text')!;
  path = document.querySelector('path')!;
  Object.assign(text, { getComputedTextLength: () => 100, getStartPositionOfChar: () => ({ x: 20, y: 90 }) });
});

test('the arc stays centered on a right-to-left baseline', () => {
  Object.assign(text, { getEndPositionOfChar: () => ({ x: -80, y: 90 }), getNumberOfChars: () => 4 });
  expect(measureText(text)).toMatchObject({ advance: 100, cx: -30, cy: 90 });
});

test('arc midpoint follows the baseline, with opposite sweeps and a minimum longer than the text', () => {
  const metrics = measureText(text);

  expect(metrics).toMatchObject({ cx: 70, cy: 90, diameter: 10 });
  expect(metrics.min * 10 * Math.PI).toBeGreaterThanOrEqual(metrics.advance);
  expect((metrics.min - 0.1) * 10 * Math.PI).toBeLessThan(metrics.advance);
  expect(arcCurve(metrics, metrics.min, false).d).toBe('M70 122 A16 16 0 0 1 70 90 A16 16 0 0 1 70 122Z');
  expect(arcCurve(metrics, metrics.min, true).d).toBe('M70 58 A16 16 0 0 0 70 90 A16 16 0 0 0 70 58Z');
  expect(arcCurve(metrics, 10, false).d).toContain('A50 50 0 0 1');
  expect(arcCurve(metrics, 10, true).d).toContain('A50 50 0 0 0');
  expect(supportsCurve(text)).toBe(true);
  text.append(text.firstElementChild!.cloneNode(true));
  expect(supportsCurve(text)).toBe(false);
});

test('a full arc gets two laps, a leading anchor and a recoverable original alignment', () => {
  const metrics = measureText(text);
  const curve = arcCurve(metrics, metrics.min, false);

  text.setAttribute('text-anchor', 'end');

  const group = makeCurveGroup(text, curve, 'dial');

  expect(group.querySelector('path')).toHaveAttribute('data-text-guide-wrap', '1');
  expect(group.querySelector('path')).toHaveAttribute('d', curve.d + ' ' + curve.d);
  expect(group.querySelector('text')).toHaveAttribute('text-anchor', 'start');
  expect(group.querySelector('text')).toHaveAttribute('data-orig-anchor', 'end');
});

test('preview is detached, apply preserves order, typography and source layer, one undo/redo swaps the label', () => {
  const original = path.parentElement!.outerHTML;
  const curve = { d: path.getAttribute('d')!, source: path };
  const preview = makeCurveGroup(text, curve, 'preview');

  expect(preview.isConnected).toBe(false);
  expect(text.querySelector('tspan')).toHaveTextContent('Beam');
  commitCurve(text, curve, nextId);

  const group = document.querySelector<SVGGElement>('[data-textpath-g]')!;
  const guide = resolveGuide(group)!;

  expect(group.nextElementSibling?.localName).toBe('circle');
  expect(group.querySelector('text')).toHaveAttribute('font-size', '20');
  expect(group.querySelector('textPath')).toHaveAttribute('href', '#' + guide.id);
  expect(group.querySelector('textPath')).toHaveAttribute('startOffset', '50%');
  expect(linkedPath(guide)).toBe(path);
  expect(guide).toHaveAttribute('display', 'none');
  expect(path.parentElement!.outerHTML).toBe(original);
  expect(mockAdd).toHaveBeenCalledTimes(1);

  const [command] = mockAdd.mock.calls[0];

  command.unapply();
  expect(document.getElementById('label')).toBe(text);
  expect(text.nextElementSibling?.localName).toBe('circle');
  command.apply();
  expect(group.isConnected).toBe(true);
  selectGuide(group, guide, nextId);
  expect(mockSelect).toHaveBeenLastCalledWith([path], true);
  expect(mockAdd).toHaveBeenCalledTimes(1);
});

test('hidden artwork is not a new candidate, and duplicate IDs from a different canvas cannot be followed', () => {
  path.parentElement!.setAttribute('display', 'none');
  expect(canPickPath(path)).toBe(false);

  const group = makeCurveGroup(text, { d: 'M0 0H40', source: path }, nextId());

  text.replaceWith(group);

  const guide = resolveGuide(group)!;

  expect(linkedPath(guide)).toBe(path);
  path.parentElement!.setAttribute('data-canvas-id', 'c1');
  expect(linkedPath(guide)).toBeNull();
});

test('a shared definition is preserved and Edit Path reuses its editable stroke on a zero power layer', () => {
  const group = makeCurveGroup(text, { d: 'M0 0H40' }, nextId());

  text.replaceWith(group);
  group.querySelector('path')!.remove();
  path.parentElement!.innerHTML = '<defs><path id="source" d="M0 0 H400"/></defs>';
  group.querySelector('textPath')!.setAttribute('href', '#source');

  const definition = resolveGuide(group)!;

  selectGuide(group, definition, nextId);

  const exposed = document.querySelector('[data-text-guide-layer] path');

  expect(exposed).toHaveAttribute('d', 'M0 0 H400');
  expect(exposed?.parentElement).toHaveAttribute('data-strength', '0');
  expect(document.querySelector('g.layer')).toHaveAttribute('data-strength', '40');
  expect(definition.closest('defs')).not.toBeNull();
  expect(resolveGuide(group)).not.toBe(definition);
  selectGuide(group, resolveGuide(group)!, nextId);
  expect(mockSelect).toHaveBeenLastCalledWith([exposed], true);
  expect(mockAdd).toHaveBeenCalledTimes(1);
});

test('guide follows edits and replacement of the source, survives deletion and stops when the editor unmounts', async () => {
  const group = makeCurveGroup(text, { d: 'M0 0H40', source: path }, nextId());

  text.replaceWith(group);

  const guide = resolveGuide(group)!;
  const stop = observeTextGuides(document.body);

  try {
    path.setAttribute('d', 'M10 10 H200');
    await waitFor(() => expect(guide).toHaveAttribute('d', 'M10 10 H200'));

    const replacement = path.cloneNode() as SVGPathElement;

    replacement.setAttribute('d', 'M30 20 H300');
    path.replaceWith(replacement);
    await waitFor(() => expect(guide).toHaveAttribute('d', 'M30 20 H300'));
    replacement.remove();
    await Promise.resolve();
    expect(guide).toHaveAttribute('d', 'M30 20 H300');
  } finally {
    stop();
  }
  group.parentElement!.append(path);
  await Promise.resolve();
  expect(guide).toHaveAttribute('d', 'M30 20 H300');
});

test.each(['rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line'])(
  'binds a %s atomically and restores the original on undo',
  (tag) => {
    const source = document.createElementNS('http://www.w3.org/2000/svg', tag) as SVGGeometryElement;

    source.id = 'newShape';
    for (const [name, value] of Object.entries({
      'data-object-name': 'Guide',
      height: '120',
      points: '0 0 200 20 10 10',
      r: '45',
      rx: '22',
      ry: '33',
      stroke: '#777',
      width: '140',
      x2: '180',
    })) {
      source.setAttribute(name, value);
    }
    path.before(source);
    expect(canPickPath(source)).toBe(true);
    commitCurve(text, { d: 'M0 0H180', source, start: 18.5 }, nextId);

    const guide = document.querySelector('[data-text-guide]')!;
    const replacement = document.getElementById('newShape')!;

    expect(replacement.localName).toBe('path');
    expect(replacement.nextSibling).toBe(path);
    expect(replacement.getAttribute('d')).toMatch(/^M/);
    expect(replacement).toHaveAttribute('data-object-name', 'Guide');
    expect(replacement).toHaveAttribute('stroke', '#777');
    expect(guide).toHaveAttribute('data-text-guide', 'newShape');
    expect(document.querySelector('textPath')).toHaveAttribute('startOffset', '18.5%');
    expect(document.querySelector('text')).toHaveAttribute('text-anchor', 'start');
    expect(mockAdd).toHaveBeenCalledTimes(1);

    const [batch] = mockAdd.mock.calls[0];

    batch.unapply();
    expect(document.getElementById('newShape')).toBe(source);
    expect(source.nextSibling).toBe(path);
    expect(text.isConnected).toBe(true);
    batch.apply();
    expect(guide.isConnected).toBe(true);
    expect(document.getElementById('newShape')).toBe(replacement);
  },
);

test('clamps an open start to the remaining advance and lets a closed one cross its seam', () => {
  const original = Object.getOwnPropertyDescriptor(SVGElement.prototype, 'getTotalLength');

  Object.defineProperty(SVGElement.prototype, 'getTotalLength', { configurable: true, value: () => 400 });
  try {
    expect(positionCurve({ d: 'M0 0H400' }, 100)).toMatchObject({ max: 75, start: 37.5 });
    expect(positionCurve({ d: 'M0 0H400' }, 500)).toBeNull();

    const curve = { ...positionCurve({ d: 'm0 0H100V100H0Z', source: path }, 100)!, start: 95 };
    const group = makeCurveGroup(text, curve, 'closed');

    expect(group.querySelector('path')).toHaveAttribute('d', 'M0 0H100V100H0Z M0 0H100V100H0Z');
    expect(group.querySelector('textPath')).toHaveAttribute('startOffset', '47.5%');
  } finally {
    if (original) Object.defineProperty(SVGElement.prototype, 'getTotalLength', original);
    else Reflect.deleteProperty(SVGElement.prototype, 'getTotalLength');
  }
});

test('does not offer guides hidden by their own or their parent inline style', () => {
  path.style.display = 'none';
  expect(canPickPath(path)).toBe(false);
  path.style.removeProperty('display');
  path.parentElement!.style.visibility = 'hidden';
  expect(canPickPath(path)).toBe(false);
});

test('carries a styled run without printing metadata or applying the initial offset twice', () => {
  text.innerHTML = '<title>Internal name</title><tspan font-weight="700" font-style="italic">AB</tspan>';
  text.setAttribute('dx', '40');
  Object.assign(text, { dx: { baseVal: [{ value: 40 }] }, x: { baseVal: [{ value: 20 }] } });

  const group = makeCurveGroup(text, { d: 'M0 0H400' }, 'guide');
  const result = group.querySelector('text')!;

  expect(result.textContent).toBe('AB');
  expect(result.getAttribute('font-weight')).toBe('700');
  expect(result.getAttribute('font-style')).toBe('italic');
  expect(result.getAttribute('data-origx')).toBe('60');
  expect(result.hasAttribute('dx')).toBe(false);
  expect(text.getAttribute('dx')).toBe('40');
});
