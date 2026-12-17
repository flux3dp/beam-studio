import calculateBase64 from './calculate-base64';
import { encodeCanvas } from './encodeCanvas';

const mockGray = jest.fn();

jest.mock('@core/helpers/swiftray-editor/client', () => ({
  tryCanvasGrayscale: (...args: unknown[]) => mockGray(...args),
}));
jest.mock('./calculate-base64', () => jest.fn());

const original = 'data:image/png;base64,YQ==';
const display = 'data:image/png;base64,Yg==';
const canvas = document.createElement('canvas');

beforeEach(() => {
  jest.clearAllMocks();
  canvas.toBlob = jest.fn((done) => done(new Blob(['a'], { type: 'image/png' })));
  canvas.toDataURL = jest.fn(() => original);
  mockGray.mockResolvedValue(new Blob(['b'], { type: 'image/png' }));
});

it('encodes the editable PNG once and sends the same full canvas for thresholding', async () => {
  await expect(encodeCanvas(canvas, false, 180, false)).resolves.toEqual({ display, original });
  expect(mockGray).toHaveBeenCalledWith(canvas, { shading: false, threshold: 180 });
  expect(canvas.toBlob).toHaveBeenCalledTimes(1);
  expect(canvas.toDataURL).not.toHaveBeenCalled();
  expect(calculateBase64).not.toHaveBeenCalled();
});

it('a full-color edit reuses the original and skips the worker', async () => {
  await expect(encodeCanvas(canvas, true, 254, true)).resolves.toEqual({ display: original, original });
  expect(mockGray).not.toHaveBeenCalled();
  expect(calculateBase64).not.toHaveBeenCalled();
});

it('falls back to the existing display conversion if the worker is unavailable', async () => {
  mockGray.mockResolvedValueOnce(null);
  jest.mocked(calculateBase64).mockResolvedValueOnce(display);
  await expect(encodeCanvas(canvas, true, 254, false)).resolves.toEqual({ display, original });
  expect(calculateBase64).toHaveBeenCalledWith(original, true, 254);
});

it('rejects an empty original before committing even when the worker succeeded', async () => {
  canvas.toBlob = (done) => done(null);
  canvas.toDataURL = () => 'data:,';
  await expect(encodeCanvas(canvas, true, 180, false)).rejects.toThrow('Could not encode');
});

it('uses the image editor default threshold for a legacy image without data-threshold', async () => {
  mockGray.mockResolvedValueOnce(null);
  await encodeCanvas(canvas, false, Number.NaN, false);
  expect(mockGray).toHaveBeenCalledWith(canvas, { shading: false, threshold: 128 });
  expect(calculateBase64).toHaveBeenCalledWith(original, false, 128);
});
