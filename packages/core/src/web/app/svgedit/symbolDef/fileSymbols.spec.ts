import layerManager from '@core/app/svgedit/layer/layerManager';
import { showUnavailableLayer } from '@core/helpers/layer/layer-helper';

import { insertSymbolInstance } from './fileSymbols';
import { placeInstance } from './instance';

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getLayerElementByName: jest.fn() }));
jest.mock('@core/app/svgedit/operations/delete', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/layer/layer-helper', () => ({ showUnavailableLayer: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('./canvasLayers', () => ({ symbolLayerKey: (name: string) => `${name}@@back` }));
jest.mock('./getters', () => ({ getDefLayerNames: () => ['Cut', 'Mark'], getSymbolDef: () => ({}) }));
jest.mock('./instance', () => ({ placeInstance: jest.fn() }));

test.each([
  ['data-lock', 'true'],
  ['display', 'none'],
])('checks %s before inserting even the first part', (attr, value) => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  layer.setAttribute(attr, value);
  jest.mocked(layerManager.getLayerElementByName).mockReturnValueOnce(null).mockReturnValueOnce(layer);
  expect(insertSymbolInstance('one', { x: 0, y: 0 })).toBeNull();
  expect(showUnavailableLayer).toHaveBeenCalledWith('Mark@@back');
  expect(placeInstance).not.toHaveBeenCalled();
});
