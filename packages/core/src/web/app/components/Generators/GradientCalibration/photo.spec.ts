import background from '@core/app/actions/beambox/preview-mode-background-drawer';
import { loadPreviewImage } from '@core/helpers/image/previewImage';

import { readPhoto } from './photo';

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  getCameraCanvasUrl: jest.fn(),
  getCoordinates: jest.fn(),
}));
jest.mock('@core/helpers/image/previewImage', () => ({ loadPreviewImage: jest.fn() }));
jest.mock('@core/helpers/gradient-calibration/chart', () => ({ renderChart: jest.fn() }));

const chart = { columns: 32, material: 'Birch', settings: [{ power: 35, speed: 150 }], size: 4 };
const image = new Image();

afterEach(() => jest.restoreAllMocks());

it('crops the existing preview to the photographed region, reducing oversized images before analysis', async () => {
  jest.mocked(background.getCameraCanvasUrl).mockResolvedValue('blob:preview');
  jest.mocked(background.getCoordinates).mockReturnValue({ maxX: 8212, maxY: 8222, minX: 20, minY: 30 });
  jest.mocked(loadPreviewImage).mockResolvedValue(image);

  const drawImage = jest.fn();

  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);

  const canvas = await readPhoto(chart, 'camera');

  expect(loadPreviewImage).toHaveBeenCalledWith('blob:preview');
  expect(canvas.width).toBe(4096);
  expect(canvas.height).toBe(4096);
  expect(drawImage).toHaveBeenCalledWith(image, 20, 30, 8192, 8192, 0, 0, 4096, 4096);
});

it('rejects a dropped non-photo instead of falling back to the current camera preview', async () => {
  jest.clearAllMocks();
  await expect(
    readPhoto(chart, 'file', new File(['{}'], 'profile.json', { type: 'application/json' })),
  ).rejects.toThrow('input');
  expect(background.getCameraCanvasUrl).not.toHaveBeenCalled();
});
