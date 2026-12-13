import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { bitmapSource } from '@core/app/svgedit/bitmapInstances/model';
import { expandBitmapUses } from '@core/app/svgedit/bitmapInstances/scene';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';

jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => Array.from(document.querySelectorAll('g.layer'), (group) => ({ getGroup: () => group })),
}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('./layerToImage', () => jest.fn());

import convertShapeToBitmap from './convertShapeToBitmap';
import layerToImage from './layerToImage';

const mockRasterize = jest.mocked(layerToImage);
const mockRender = jest.mocked(updateImageDisplay);

beforeEach(() => {
  jest.clearAllMocks();
  useDocumentStore.setState({ workarea: 'ado1' });
  document.body.innerHTML = `
    <svg id="svg_defs"><defs>
      <symbol id="photo" data-bitmap="1"><image id="pixels" href="data:image/png;base64,MONO"/></symbol>
    </defs></svg>
    <svg id="svgcontent">
      <g class="layer" data-module="${LayerModule.PRINTER}">
        <path id="before"/><use data-bitmap="1" href="#photo" id="placement"/><path id="after"/>
      </g>
      <g class="layer" id="uv" data-module="${LayerModule.UV_VARNISH}">
        <path/><image id="ordinary"/><path/>
      </g>
    </svg>`;

  let counter = 0;

  URL.createObjectURL = jest.fn(() => 'blob:temp-' + ++counter);
  URL.revokeObjectURL = jest.fn();
  mockRasterize.mockImplementation(async (layer) => {
    expandBitmapUses(layer.cloneNode(true) as Element, true);

    return { bbox: { height: 12, width: 24, x: 5, y: 3 }, rgbBlob: new Blob() };
  });
  mockRender.mockResolvedValue(undefined);
});

test('keeps shared and ordinary images separate and cleans the temporary shape rasters once', async () => {
  const before = document.body.innerHTML;
  const placement = document.getElementById('placement')!;
  const pixels = bitmapSource(placement);
  const revert = await convertShapeToBitmap();

  expect(mockRasterize).toHaveBeenCalledTimes(2);
  expect(mockRasterize).toHaveBeenCalledWith(placement.parentElement, expect.objectContaining({ shapesOnly: true }));
  expect(document.querySelectorAll('g.layer path')).toHaveLength(0);
  expect(document.querySelectorAll('g.layer image')).toHaveLength(3);
  expect(document.getElementById('placement')).toBe(placement);
  expect(bitmapSource(placement)).toBe(pixels);
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  revert();
  revert();
  expect(document.body.innerHTML).toBe(before);
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
});

test.each(['missing reference', 'decode'])('rolls back every concurrent layer after %s failure', async (reason) => {
  if (reason === 'missing reference') document.querySelector('symbol')!.remove();
  else mockRender.mockRejectedValueOnce(new Error('decode'));

  const before = document.body.innerHTML;
  const beforePath = document.getElementById('before');

  await expect(convertShapeToBitmap()).rejects.toThrow(reason === 'decode' ? 'decode' : 'Missing bitmap source');
  expect(document.body.innerHTML).toBe(before);
  expect(document.getElementById('before')).toBe(beforePath);
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(reason === 'decode' ? 2 : 1);
});
