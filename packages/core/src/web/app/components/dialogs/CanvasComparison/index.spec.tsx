import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { filterCanvasLayers, pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import workareaManager from '@core/app/svgedit/workarea';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import shortcuts from '@core/helpers/shortcuts';

import CanvasComparison from './CanvasComparison';
import { captureComparison } from './snapshot';

jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: jest.requireActual('zustand').create(() => ({ rotary_mode: false })),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 2100, minY: 0, width: 3000 }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => useCanvasesStore.getState().activeCanvasId,
  getCanvasLayers: (id: string) =>
    filterCanvasLayers(document.querySelectorAll('#svgcontent > g.layer'), id).map((group) => ({
      getGroup: () => group,
      isVisible: () => group.getAttribute('display') !== 'none',
    })),
  getCurrentLayerName: () => 'Plate',
}));

const close = jest.fn();
const plate = '<rect width="1500" height="800" x="750" y="600" fill="none" stroke="#333" />';
const hole = (x: number) => `<circle cx="${x}" cy="1000" r="70" />`;
const view = () => screen.getByTestId('comparison-view');
const current = () => view().querySelector('[data-version="current"]')!;
const reference = () => view().querySelector('[data-version="reference"]')!;
const click = (testId: string) => fireEvent.click(screen.getByTestId('compare-' + testId));
const scene = () => document.getElementById('svgcontent')!;
const output = () => {
  const copy = scene().cloneNode(true) as Element;

  pruneToCanvas(copy);

  return copy.outerHTML;
};
const open = (id = 'c0') => render(<CanvasComparison onClose={close} referenceId={id} />);

beforeEach(() => {
  jest.clearAllMocks();
  workareaManager.minY = 0;
  useDocumentStore.setState({ rotary_mode: false });
  useCanvasesStore.setState({
    activeCanvasId: 'copy',
    canvases: [
      { id: 'c0', name: 'Plate' },
      { id: 'copy', name: 'Plate' },
    ],
  });
  document.body.innerHTML = `
    <svg id="svgcontent" viewBox="0 0 3000 2100">
      <g class="layer" clip-path="url(#scene_mask)"><title>Plate</title>${plate}${hole(930)}</g>
      <g class="layer" data-canvas-id="copy"><title>Copy</title>${plate}${hole(970)}
        <filter id="filter#333333"><feColorMatrix type="matrix" /></filter>
      </g>
    </svg>`;
});

test('same-name canvases share the bed, keep the 4 mm shift and never enter the scene, output or history', () => {
  const original = scene().outerHTML;
  const before = output();
  const history = useHistoryStore.getState();
  const { unmount } = open();

  expect(shortcuts.isInBaseScope()).toBe(false);
  expect(screen.getByTestId('compare-current')).toHaveTextContent('(2) Plate');
  expect(screen.getByTestId('compare-reference')).toHaveTextContent('(1) Plate');
  expect(view()).toHaveAttribute('viewBox', '0 0 3000 2100');
  expect(current()).not.toHaveAttribute('stroke-dasharray');
  expect(reference()).toHaveAttribute('stroke-dasharray', '6 4');
  expect(current().querySelector('circle')).toHaveAttribute('cx', '970');
  expect(reference().querySelector('circle')).toHaveAttribute('cx', '930');
  expect(current().querySelector('circle')).toHaveAttribute('cy', '1000');
  expect(reference().querySelector('circle')).toHaveAttribute('cy', '1000');
  expect(current().querySelector('rect')!.outerHTML).toBe(reference().querySelector('rect')!.outerHTML);
  expect(reference().querySelector('rect')).toHaveAttribute('vector-effect', 'non-scaling-stroke');
  expect(scene().contains(view())).toBe(false);
  expect(output()).toBe(before);
  expect(useCanvasesStore.getState().activeCanvasId).toBe('copy');
  expect(scene().querySelectorAll('.layer')).toHaveLength(2);

  fireEvent.keyDown(view(), { key: 'Escape', keyCode: 27 });
  expect(close).toHaveBeenCalledTimes(1);
  unmount();
  expect(shortcuts.isInBaseScope()).toBe(true);
  expect(scene().outerHTML).toBe(original);
  expect(output()).toBe(before);
  expect(useHistoryStore.getState()).toBe(history);
});

test('changing which version is active only reverses the line styles', () => {
  useCanvasesStore.setState({ activeCanvasId: 'c0' });
  open('copy');

  expect(current().querySelector('circle')).toHaveAttribute('cx', '930');
  expect(reference().querySelector('circle')).toHaveAttribute('cx', '970');
});

test('zoom, keyboard pan, single versions and hold-to-peek keep a common viewport', () => {
  open();
  click('zoom-in');
  expect(view()).toHaveAttribute('viewBox', '750 525 1500 1050');
  click('zoom-in');
  expect(view()).toHaveAttribute('viewBox', '1125 787.5 750 525');
  fireEvent.keyDown(view(), { key: 'ArrowLeft' });

  const panned = view().getAttribute('viewBox');

  expect(panned).not.toBe('1125 787.5 750 525');
  click('reference');
  expect(current()).toHaveAttribute('display', 'none');
  expect(reference()).not.toHaveAttribute('display');
  click('current');
  expect(reference()).toHaveAttribute('display', 'none');
  fireEvent.keyDown(window, { key: 'r' });
  expect(current()).toHaveAttribute('display', 'none');
  fireEvent.keyUp(window, { key: 'r' });
  expect(reference()).toHaveAttribute('display', 'none');
  fireEvent.keyDown(window, { key: 'r' });
  fireEvent.blur(window);
  expect(reference()).toHaveAttribute('display', 'none');
  click('overlay');
  expect(current()).not.toHaveAttribute('display');
  expect(reference()).not.toHaveAttribute('display');
  expect(view().getAttribute('viewBox')).toBe(panned);
  click('reset');
  expect(view()).toHaveAttribute('viewBox', '0 0 3000 2100');
});

test('multi-selection is restored in a copy and invisible content stays out, including hidden unsupported objects', () => {
  scene().innerHTML = `
    <g class="layer"><title>Plate</title>${plate}</g>
    <g class="layer" data-canvas-id="copy"><title>Copy</title><image display="none" /></g>
    <g class="layer" display="none" data-canvas-id="copy"><title>Hidden</title><text>Hidden</text></g>
    <g data-tempgroup="true" transform="translate(10 20)">
      <g data-original-layer="Copy" transform="scale(2)">
        <path id="selected" data-object-name="Circle" d="M10 5H20" stroke="red" fill="none" />
        <path visibility="hidden" d="M50 20H80"/>
        <g style="display: none"><image /></g>
      </g>
      <rect data-original-layer="Hidden" width="50" height="100" />
    </g>`;

  const before = scene().outerHTML;
  const selected = scene().querySelector('#selected');

  open();

  expect(current().querySelectorAll('path')).toHaveLength(1);
  expect(current().querySelector('path')).toHaveAttribute('d', 'M10 5H20');
  expect(current().querySelector('g[transform]')).toHaveAttribute('transform', 'translate(10 20) scale(2)');
  expect(view().querySelector('[id="selected"], [data-object-name], [data-original-layer], .layer')).toBeNull();
  expect(current().querySelector('rect, text, image')).toBeNull();
  expect(scene().querySelector('#selected')).toBe(selected);
  expect(scene().outerHTML).toBe(before);
});

test.each([
  ['<image href="data:image/png;base64,test" />', 'Images, symbols'],
  ['<g><use href="#somewhere" /></g>', 'Images, symbols'],
  ['<path d="M1 1L2 2" clip-path="url(#clip)"/>', 'Images, symbols'],
  ['<rect width="40" height="60" filter="url(#filter1)"/>', 'Images, symbols'],
  ['<rect width="40" height="60" style="width: 100px"/>', 'Images, symbols'],
  ['<rect width="100" height="100" onmouseover="alert(1)"/>', 'Images, symbols'],
  ['<text>Title</text>', 'editable text'],
])('reject a whole version with unsupported content %s, never showing partial results', (markup, message) => {
  scene().querySelector('g.layer')!.insertAdjacentHTML('beforeend', markup);
  open();
  expect(screen.getByRole('alert')).toHaveTextContent('(1) Plate');
  expect(screen.getByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByTestId('comparison-view')).toBeNull();
});

test('empty, invalid or removed canvases cannot be mistaken for a match', () => {
  expect(captureComparison('copy')).toEqual({ issue: 'failed' });
  expect(captureComparison('removed')).toEqual({ issue: 'failed' });
  scene().querySelector('g.layer')!.setAttribute('display', 'none');
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  scene().remove();
  expect(captureComparison('c0')).toEqual({ issue: 'failed' });
});

test('a visible child can override inherited visibility but cannot undo display none', () => {
  scene().querySelector('g.layer')!.innerHTML = `
    <g visibility="hidden">
      <rect width="50" height="40"/>
      <g><circle visibility="visible" cx="20" cy="20" r="10"/></g>
    </g>
    <g display="none"><circle visibility="visible" r="20"/></g>`;
  open();
  expect(reference().querySelectorAll('circle')).toHaveLength(1);
  expect(reference().querySelector('rect')).toBeNull();
});

test('unstroked straight subpaths have no area to fill, but an open triangle does', () => {
  const layer = scene().querySelector('g.layer')!;

  layer.innerHTML = `
    <path d="M20 10L30 20L40 30Z M50 10V120"/>
    <polyline points="20,10 30,20"/>
  `;
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  layer.innerHTML = '<path d="M20 10L30 20L40 10"/><path d="M20 10L30 20" stroke="red"/>';
  open();
  expect(reference().querySelectorAll('path')).toHaveLength(2);
});

test('a reference with only empty or fully transparent shapes has no visible geometry', () => {
  scene().querySelector('g.layer')!.innerHTML = `
      <rect height="30" width="0" />
      <path d="M10 20" />
      <g opacity="0"><circle cx="10" cy="20" r="10" /></g>
      <path fill="none" stroke="transparent" d="M10 20L40 50" />`;

  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
});

test.each(['#fff0', '#FFFFFF00', 'rgba(255,255,255,0.0)', 'rgb(255 255 255 / 0%)'])(
  'zero-alpha fill and stroke both disappear for %s',
  (color) => {
    scene().querySelector('g.layer')!.innerHTML = `
      <rect x="500" y="500" width="150" height="100" fill="${color}"/>
      <path d="M10 10H100" fill="none" stroke="${color}"/>`;

    expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  },
);

test('a visible fill or stroke still contributes its outline', () => {
  scene().querySelector('g.layer')!.innerHTML = `
    <rect width="10" height="20" fill="#fff0" stroke="#abcdef01" />
    <circle cx="20" cy="20" r="10" fill="rgba(0,0,0,0.1)" stroke="#ffffff00" />`;
  open();
  expect(reference().querySelectorAll('rect, circle')).toHaveLength(2);
});

test.each([
  '<rect x="4000" y="4000" width="150" height="100"/>',
  '<rect x="-50" y="-50" width="3200" height="2200"/>',
  '<path d="M100 100L100 100"/>',
])('no comparison when no outline reaches the bed (%s)', (markup) => {
  scene().querySelector('g.layer')!.innerHTML = markup;
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
});

test('nested transforms can collapse an outline, move it outside or bring part of it back onto the bed', () => {
  const layer = scene().querySelector('g.layer')!;

  layer.innerHTML = '<g transform="scale(0)"><rect width="60" height="20" transform="translate(500 0)"/></g>';

  // jsdom lacks SVGTransformList. Supply the browser's matrices for the two fixtures.
  const scale = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 };
  const translation = { a: 1, b: 0, c: 0, d: 1, e: 500, f: 0 };

  for (const [index, matrix] of [scale, translation].entries()) {
    Object.defineProperty(layer.querySelectorAll('[transform]')[index], 'transform', {
      value: { baseVal: { getItem: () => ({ matrix }), numberOfItems: 1 } },
    });
  }
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  layer.firstElementChild!.setAttribute('transform', 'scale(1)');
  layer.querySelector('rect')!.setAttribute('transform', 'translate(4000 0)');
  translation.e = 4000;
  scale.a = scale.d = 1;
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  layer.firstElementChild!.setAttribute('transform', 'scale(0.745)');
  scale.a = scale.d = 0.745;
  expect(captureComparison('c0')).toHaveProperty('reference');
});

test.each([
  'stroke-dasharray="20 10"',
  'style="stroke-dasharray:4px, 2px"',
  'stroke-dasharray="20 10" style="stroke-dasharray:none"',
])('a source dash pattern cannot be mistaken for the reference legend (%s)', (dash) => {
  scene().querySelector('g.layer rect')!.insertAdjacentHTML('afterend', `<path d="M1 1H50" stroke="red" ${dash}/>`);
  open();
  expect(screen.queryByTestId('comparison-view')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('Dashed line · Not Supported');
});

test('reject inherited dashes but allow an explicit solid override and all-zero arrays', () => {
  const layer = scene().querySelector('g.layer')!;

  layer.innerHTML = '<g stroke-dasharray="20 10"><line x2="80" y2="50" stroke="red"/></g>';
  expect(captureComparison('c0')).toMatchObject({ issue: 'dashed' });
  layer.querySelector('line')!.setAttribute('stroke-dasharray', 'none');
  expect(captureComparison('c0')).toHaveProperty('reference');
  layer.querySelector('line')!.setAttribute('stroke-dasharray', '0 0');
  expect(captureComparison('c0')).toHaveProperty('reference');
});

test('a broken path produces an error instead of leaving out one shape', () => {
  scene().querySelector('g.layer')!.insertAdjacentHTML('beforeend', '<path d="M0 0L10" />');
  open();
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load both canvases');
  expect(screen.queryByTestId('comparison-view')).toBeNull();
});

test('both versions must share an aligned, flat work area, including its expansion', () => {
  workareaManager.minY = -400;
  expect(captureComparison('c0')).toMatchObject({ bounds: { y: -400 } });
  scene().setAttribute('viewBox', '1 0 3000 2100');
  expect(captureComparison('c0')).toEqual({ issue: 'alignment' });
  scene().setAttribute('viewBox', '0 0 3100 2100');
  expect(captureComparison('c0')).toEqual({ issue: 'alignment' });
  scene().setAttribute('viewBox', '0 0 3000 2100');
  useDocumentStore.setState({ rotary_mode: true });
  expect(captureComparison('c0')).toEqual({ issue: 'alignment' });
});

test.each([
  () => useCanvasesStore.setState({ activeCanvasId: 'c0' }),
  () => useCanvasesStore.setState({ canvases: [{ id: 'copy', name: 'Plate' }] }),
  () => useHistoryStore.setState({ version: 2 }),
  () => useCanvasStore.setState({ mode: CanvasMode.PathPreview }),
  () => notifyDocumentReplaced(),
])('the comparison closes on editor changes and stops listening after unmount (%#)', (change) => {
  const { unmount } = open();

  act(() => change());
  expect(close).toHaveBeenCalledTimes(1);
  unmount();
  act(() => change());
  expect(close).toHaveBeenCalledTimes(1);
});

test('a filled path closes each subpath and a polyline closes only when filled', () => {
  scene().querySelector('g.layer')!.innerHTML = `
    <path d="M20 10H30V20 M50 10H70V40"/>
    <polyline points="100,100 200,100 200,200"/>
    <polyline points="300,300 400,300 400,400" fill="none" stroke="red"/>
  `;

  const before = scene().outerHTML;

  open();

  const paths = reference().querySelectorAll('path');

  expect(paths[0].getAttribute('d')?.match(/z/gi)).toHaveLength(2);
  expect(paths[1].getAttribute('d')).toMatch(/z$/i);
  expect(reference().querySelector('polyline')).toHaveAttribute('points', '300,300 400,300 400,400');
  expect(scene().outerHTML).toBe(before);
});

test('coincident contours cancel by the inherited fill rule without removing a painted stroke', () => {
  const layer = scene().querySelector('g.layer')!;
  const rect = 'M20 20H60V60H20Z';
  const reversed = 'M20 20V60H60V20Z';

  layer.innerHTML = `<path d="${rect} ${reversed}"/>`;
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  layer.innerHTML = `<path d="${rect} ${reversed}" stroke="red"/>`;
  expect(captureComparison('c0')).toHaveProperty('reference');
  layer.innerHTML = `<g fill-rule="evenodd"><path d="${rect} ${rect}"/></g>`;
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
  layer.innerHTML = `<path d="${rect} ${rect}"/>`;
  expect(captureComparison('c0')).toHaveProperty('reference');
});

test('dash styles do not suppress filled shapes with invisible strokes', () => {
  scene().querySelector('g.layer')!.innerHTML = `
    <g stroke-dasharray="4 2">
      <circle cx="50" cy="50" r="20" stroke="none" />
      <rect width="30" height="30" stroke="red" stroke-width="0" />
    </g>`;
  open();
  expect(reference().querySelectorAll('rect, circle')).toHaveLength(2);
});

test('uses the group transform origin both to measure and to draw', () => {
  const layer = scene().querySelector('g.layer')!;

  layer.innerHTML =
    '<g transform="rotate(90)" transform-origin="1000 1000"><rect x="900" y="950" width="200" height="100"/></g>';

  const matrix = { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 };

  Object.defineProperty(layer.firstElementChild!, 'transform', {
    value: { baseVal: { getItem: () => ({ matrix }), numberOfItems: 1 } },
  });
  open();
  expect(reference().querySelector('g[transform]')).toHaveAttribute(
    'transform',
    'translate(1000 1000) rotate(90) translate(-1000 -1000)',
  );
  layer.firstElementChild!.setAttribute('transform-origin', '50% 50%');
  expect(captureComparison('c0')).toMatchObject({ issue: 'unsupported' });
});

test('dragging after wheel zoom uses the latest centre without measuring on pointer moves', () => {
  open();
  click('zoom-in');

  const svg = view();
  const rect = jest.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    height: 210,
    left: 0,
    top: 0,
    width: 300,
  } as DOMRect);
  const box = () => svg.getAttribute('viewBox')!.split(' ').map(Number);
  const pointer = (type: string, clientX: number) =>
    fireEvent(
      svg,
      Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY: 120 }), { pointerId: 1 }),
    );

  svg.setPointerCapture = jest.fn();
  pointer('pointerdown', 180);
  pointer('pointermove', 220);
  fireEvent.wheel(svg, { clientX: 220, clientY: 120, deltaY: -120 });

  const [left, top, width] = box();

  pointer('pointermove', 221);
  expect(box()[0]).toBeCloseTo(left - width / 300);
  expect(box()[1]).toBeCloseTo(top);
  expect(rect).toHaveBeenCalledTimes(2);
});

test('does not invent material from transparent or line-shaped fills', () => {
  scene().querySelector('g.layer')!.innerHTML =
    '<rect color="transparent" fill="currentColor" width="50" height="20"/>' +
    '<g fill="none"><rect fill="inherit" width="20" height="40"/></g>' +
    '<path d="M10 10Q50 50 100 100"/><circle cx="100" cy="100" r="20" opacity="-1"/>';
  expect(captureComparison('c0')).toMatchObject({ issue: 'empty' });
});

test('keeps a zero-length round stroke as a visible dot', () => {
  scene().querySelector('g.layer')!.innerHTML =
    '<path d="M100 100L100 100" fill="none" stroke="black" stroke-width="20" stroke-linecap="round"/>';
  expect(captureComparison('c0')).toHaveProperty('reference');
});
