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
jest.mock('@core/helpers/image/getExifRotationFlag', () => () => 1);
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

  beforeEach(() => {
    jest.clearAllMocks();

    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    elem.setAttribute('origImage', 'blob:source');
    mockAddSvgElementFromJson.mockReturnValue(elem);

    class FileReaderMock {
      onloadend: ((event: { target: { result: ArrayBuffer } }) => void) | null = null;

      readAsArrayBuffer = () => this.onloadend?.({ target: { result: new ArrayBuffer(1) } });
    }

    class ImageMock {
      height = 20;
      onerror: (() => void) | null = null;
      onload: (() => void) | null = null;
      style = { opacity: '' };
      width = 40;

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

  test('a failed image decode settles and releases the source before creating a layer', async () => {
    const beforeInsert = jest.fn();

    mockOnDecode.mockReturnValueOnce('failed');
    await expect(readBitmapFile(new Blob(['invalid']), { beforeInsert })).rejects.toThrow();
    expect(beforeInsert).not.toHaveBeenCalled();
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:source');
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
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
