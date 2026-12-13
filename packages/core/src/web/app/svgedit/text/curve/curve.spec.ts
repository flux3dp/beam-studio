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
import { arcCurve, makeCurveGroup, measureText, supportsCurve } from './model';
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

test('arc midpoint follows the baseline, with opposite sweeps and a minimum longer than the text', () => {
  const metrics = measureText(text);

  expect(metrics).toMatchObject({ cx: 70, cy: 90, diameter: 10 });
  expect(metrics.min * 5 * Math.PI).toBeGreaterThan(metrics.advance);
  expect(arcCurve(metrics, 10, false).d).toContain('A50 50 0 0 1');
  expect(arcCurve(metrics, 10, true).d).toContain('A50 50 0 0 0');
  expect(supportsCurve(text)).toBe(true);
  text.append(text.firstElementChild!.cloneNode(true));
  expect(supportsCurve(text)).toBe(false);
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
