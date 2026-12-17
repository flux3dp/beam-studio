jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

let mockId = 0;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (value: unknown) => void) =>
    cb({
      Canvas: {
        getCurrentDrawing: () => ({ copyElem: (elem: Element) => elem.cloneNode(true) }),
        getNextId: () => `svg_${++mockId}`,
      },
    }),
}));

import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';

import { getPartLayerName, placeInstance, syncInstanceParts } from './instance';

const definition = () => document.querySelector<SVGSymbolElement>('symbol')!;
const place = (id: string, batch = new history.BatchCommand()) =>
  placeInstance(definition(), { instanceId: id, transform: 'matrix(1,0,0,1,10,20)' }, batch);

beforeEach(() => {
  window.svgedit.transformlist = {
    getTransformList: () => ({ numberOfItems: 0 }),
    removeElementFromListMap: jest.fn(),
  };
  window.svgedit.utilities = { ...window.svgedit.utilities, getRotationAngleFromTransformList: () => 0 };
  document.body.innerHTML = `
    <svg id="svgcontent">
      <metadata class="beam-canvases">{"version":1,"canvases":[{"id":"c0","name":"A"},{"id":"back","name":"B"}]}</metadata>
      <g class="layer" data-color="#3168EB" data-speed="25" data-lock="true"><title>Cut</title></g>
      <g class="layer" data-color="#008759" data-canvas-id="back"><title>Score@@back</title></g>
    </svg>
    <svg id="svg_defs"><defs>
      <symbol data-symbol-def="d"><g data-symbol-layer="Cut"><path fill="none" stroke="#3168EB" /></g></symbol>
    </defs></svg>`;
  layerManager.reset(document.querySelector<SVGSVGElement>('#svgcontent')!, true);
  layerManager.setActiveCanvas('back');
});

test('insert creates a visible local layer once and restores the same layer and instance on redo', () => {
  const batch = new history.BatchCommand();
  const [part] = place('new', batch);
  const layer = part.parentElement!;

  expect(getPartLayerName(part)).toBe('Cut@@back');
  expect(layer.getAttribute('data-color')).toBe('#3168EB');
  expect(layer.getAttribute('data-speed')).toBe('25');
  expect(layer.hasAttribute('data-lock')).toBe(false);
  expect(layer.getAttribute('data-canvas-id')).toBe('back');
  expect(layer.getAttribute('data-layer-verbal-name')).toBe('Cut');
  expect(layerManager.getDocumentLayerByName('Cut')!.getGroup().querySelector('path')).toBeNull();

  batch.unapply();
  expect(layerManager.getAllLayerNames()).toEqual(['Score@@back']);
  expect(part.isConnected).toBe(false);
  batch.apply();
  expect(layerManager.getLayerElementByName('Cut@@back')).toBe(layer);
  expect(part.parentElement).toBe(layer);

  layer.setAttribute('data-color', '#D71A29');
  expect(place('another')[0].parentElement).toBe(layer);
  expect(layer.getAttribute('data-color')).toBe('#D71A29');
  expect(layerManager.getCanvasDisplayNames()).toEqual(['Score', 'Cut']);
});

test('apply from another canvas rebuilds each part on its own canvas, including newly added layers', () => {
  const [part] = place('new');
  const layer = part.parentElement;
  const def = definition();

  layerManager.setActiveCanvas('c0');
  def.insertAdjacentHTML('beforeend', '<g data-symbol-layer="Extra"><circle /></g>');

  const batch = new history.BatchCommand();
  const parts = syncInstanceParts([part], def, batch);

  expect(parts[0].parentElement).toBe(layer);
  expect(parts.map(getPartLayerName)).toEqual(['Cut@@back', 'Extra@@back']);
  expect(layerManager.getDocumentLayerByName('Extra@@back')!.getColor()).toBe('#333333');
  expect(layerManager.getActiveCanvasId()).toBe('c0');
  expect(layerManager.getCurrentLayerName()).toBe('Cut');
  expect(layerManager.getAllLayerNames()).toEqual(['Cut']);
  batch.unapply();
  expect(part.parentElement).toBe(layer);
  expect(layerManager.getDocumentLayerByName('Extra@@back')).toBeNull();
});

test('insert from a named canvas to the first never carries its canvas tag or layer key', () => {
  definition().firstElementChild!.setAttribute('data-symbol-layer', 'Score@@back');
  layerManager.setActiveCanvas('c0');

  const [part] = place('first');
  const layer = part.parentElement!;

  expect(getPartLayerName(part)).toBe('Score');
  expect(layer.getAttribute('data-color')).toBe('#008759');
  expect(layer.hasAttribute('data-canvas-id')).toBe(false);
  expect(layer.hasAttribute('data-layer-verbal-name')).toBe(false);
});
