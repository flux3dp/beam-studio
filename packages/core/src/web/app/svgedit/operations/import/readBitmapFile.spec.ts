const mockPath = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({ getPathForFile: (...args: unknown[]) => mockPath(...args) }));

const mockWorker = jest.fn();
const mockBlobToDataUrl = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ image_downsampling: false }) },
}));
jest.mock('@core/helpers/image/originalColors', () => ({
  blobToDataUrl: (...args: unknown[]) => mockBlobToDataUrl(...args),
}));
jest.mock('@core/helpers/swiftray-editor/client', () => ({
  tryImportGrayscale: (...args: unknown[]) => mockWorker(...args),
}));

const mockAddSvgElementFromJson = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockImageData = jest.fn();
const mockSelectOnly = jest.fn();
const mockSetHref = jest.fn();
const mockUpdateElementColor = jest.fn();
const mockOnDecode = jest.fn();
const mockRevokeObjectURL = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  InsertElementCommand: jest.fn(),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: mockAddCommandToHistory }));
jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: mockSelectOnly }));
jest.mock('@core/helpers/color/updateElementColor', () => mockUpdateElementColor);
jest.mock('@core/helpers/image-data', () => mockImageData);
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (svg: unknown) => void) =>
    callback({
      Canvas: {
        addSvgElementFromJson: mockAddSvgElementFromJson,
        getNextId: () => 'svg_1',
        setHref: mockSetHref,
      },
    }),
}));

import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';

import readBitmapFile from './readBitmapFile';

describe('readBitmapFile', () => {
  const originalFileReader = global.FileReader;
  const originalImage = global.Image;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  let dimensions = { height: 20, width: 40 };

  beforeEach(() => {
    dimensions = { height: 20, width: 40 };
    jest.clearAllMocks();

    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    elem.setAttribute('origImage', 'blob:source');
    mockAddSvgElementFromJson.mockReturnValue(elem);

    class FileReaderMock {
      onloadend: ((event: { target: { result: ArrayBuffer } }) => void) | null = null;

      readAsArrayBuffer = () => this.onloadend?.({ target: { result: new ArrayBuffer(1) } });
    }

    class ImageMock {
      naturalHeight = dimensions.height;
      onerror: (() => void) | null = null;
      onload: (() => void) | null = null;
      style = { opacity: '' };
      naturalWidth = dimensions.width;

      set src(_value: string) {
        queueMicrotask(() => {
          if (mockOnDecode() === 'failed') this.onerror?.();
          else this.onload?.();
        });
      }
    }

    Object.defineProperty(global, 'FileReader', { configurable: true, value: FileReaderMock });
    Object.defineProperty(global, 'Image', { configurable: true, value: ImageMock });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:source' });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: mockRevokeObjectURL });
  });

  afterAll(() => {
    Object.defineProperty(global, 'FileReader', { configurable: true, value: originalFileReader });
    Object.defineProperty(global, 'Image', { configurable: true, value: originalImage });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL });
  });

  test.each([false, true])('drops a stale decode before insertion (embedded %s)', async (embedded) => {
    const beforeInsert = jest.fn();

    mockOnDecode.mockImplementationOnce(() => notifyDocumentReplaced());
    expect(await readBitmapFile(new Blob(['photo']), embedded ? { beforeInsert } : {})).toBeNull();
    expect(beforeInsert).not.toHaveBeenCalled();
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:source');
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
    expect(mockSelectOnly).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  it('records a native path when supplied and a browser filename otherwise, leaving anonymous blobs alone', async () => {
    const path = '/Users/測試/photos & art/a.png';

    mockPath.mockReturnValueOnce(path);
    await readBitmapFile(new File(['photo'], 'a.png'));
    await readBitmapFile(new File(['photo'], 'browser.png'));
    await readBitmapFile(new Blob(['anonymous']));
    expect(mockAddSvgElementFromJson.mock.calls.map(([{ attr }]) => attr['data-original-path'])).toEqual([
      path,
      'browser.png',
      undefined,
    ]);
    expect(mockPath).toHaveBeenCalledTimes(2);
  });

  test('a failed image decode settles and releases the source before creating a layer', async () => {
    const beforeInsert = jest.fn();

    mockOnDecode.mockReturnValueOnce('failed');
    await expect(readBitmapFile(new Blob(['invalid']), { beforeInsert })).rejects.toThrow();
    expect(beforeInsert).not.toHaveBeenCalled();
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:source');
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
  });

  test.each([
    [{ height: 80, width: 15 }, 15, 7.5],
    [{ height: 8, width: 120 }, 16, 8],
    [{ height: 80, width: 90 }, 40, 20],
    [undefined, 40, 20],
  ] as const)(
    'fits only the SVG frame to %j, keeping the decoded orientation and original pixels',
    async (fit, width, height) => {
      await readBitmapFile(new Blob(['photo']), { fit });

      expect(mockAddSvgElementFromJson.mock.calls[0][0].attr).toMatchObject({ height, width, x: 0, y: 0 });
      expect(mockImageData).toHaveBeenCalledWith('blob:source', expect.objectContaining({ height: 20, width: 40 }));
    },
  );

  it('prepares a large upright grayscale import once at native size before inserting its fitted frame', async () => {
    dimensions = { height: 4000, width: 3000 };

    const png = new Blob(['gray']);

    mockWorker.mockResolvedValueOnce(png);
    mockBlobToDataUrl.mockResolvedValueOnce('data:image/png;base64,DISPLAY');

    const elem = await readBitmapFile(new Blob(['photo']), { fit: { height: 3750, width: 4000 } });

    expect(mockWorker).toHaveBeenCalledWith(expect.any(Blob), 3000, 4000);
    expect(mockBlobToDataUrl).toHaveBeenCalledWith(png);
    expect(mockImageData).not.toHaveBeenCalled();
    expect(mockAddSvgElementFromJson.mock.calls[0][0].attr).toMatchObject({ height: 3750, width: 2812.5 });
    expect(mockSetHref).toHaveBeenCalledWith(elem, 'data:image/png;base64,DISPLAY');
    expect(mockUpdateElementColor).toHaveBeenCalledWith(elem, { grayscalePrepared: true });
  });

  it('drops a background result when the user opens a different document', async () => {
    dimensions = { height: 4000, width: 3000 };
    mockWorker.mockImplementationOnce(() => {
      notifyDocumentReplaced();

      return new Blob();
    });
    expect(await readBitmapFile(new Blob(), { fit: { height: 800, width: 900 } })).toBeNull();
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:source');
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
    expect(mockBlobToDataUrl).not.toHaveBeenCalled();
  });

  it.each([true, false])('retains browser fallback for unsupported workers and full color (gray %s)', async (gray) => {
    dimensions = { height: 4000, width: 3000 };
    mockWorker.mockResolvedValue(null);
    await readBitmapFile(new Blob(), { fit: { height: 800, width: 900 }, gray });

    expect(mockWorker).toHaveBeenCalledTimes(gray ? 1 : 0);
    expect(mockImageData).toHaveBeenCalledWith('blob:source', expect.objectContaining(dimensions));
  });

  test('a photo-plane processing error settles before creating an orphaned image or history', async () => {
    const beforeInsert = jest.fn();

    mockImageData.mockImplementationOnce(async (_, options) => options.onError?.(new Error('Rendering failed')));

    const loading = readBitmapFile(new Blob(['photo']), { beforeInsert, waitForImage: true });

    await expect(Promise.race([loading, new Promise((resolve) => setTimeout(resolve, 100))])).rejects.toThrow(
      'Rendering failed',
    );
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:source');
    expect(beforeInsert).not.toHaveBeenCalled();
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('a delayed import display cannot overwrite a replacement made after insertion', async () => {
    let complete!: (result: { pngBase64: string }) => void;

    mockImageData.mockImplementationOnce(async (_, options) => {
      complete = options.onComplete;
    });

    const elem = await readBitmapFile(new Blob(['photo']), { fit: { height: 50, width: 100 } });

    elem!.setAttribute('origImage', 'blob:replacement');
    elem!.setAttribute('href', 'blob:new-display');
    complete({ pngBase64: 'data:image/png;base64,OLD' });
    await Promise.resolve();
    expect(mockSetHref).not.toHaveBeenCalled();
  });

  test('a decoded image is inserted on its intended layer before display processing completes', async () => {
    const beforeInsert = jest.fn();
    let complete: ((result: { pngBase64: string }) => void) | undefined;

    mockImageData.mockImplementation((_source, options) => {
      complete = options.onComplete;
    });

    let settled = false;
    const promise = readBitmapFile(new File(['photo'], 'photo.png', { type: 'image/png' }), { beforeInsert }).then(
      (elem) => {
        settled = true;

        return elem;
      },
    );

    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(mockImageData).toHaveBeenCalled();
    expect(beforeInsert.mock.invocationCallOrder[0]).toBeLessThan(
      mockAddSvgElementFromJson.mock.invocationCallOrder[0],
    );
    expect(settled).toBe(false);

    complete?.({ pngBase64: 'data:image/png;base64,MONOCHROME==' });

    const elem = await promise;

    expect(mockSetHref).toHaveBeenCalledWith(elem, 'data:image/png;base64,MONOCHROME==');
    expect(mockUpdateElementColor).toHaveBeenCalledWith(elem);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockRevokeObjectURL).not.toHaveBeenCalled();
    expect(settled).toBe(true);
  });
});
