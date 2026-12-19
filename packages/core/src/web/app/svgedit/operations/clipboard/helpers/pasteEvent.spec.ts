import fetchMock from 'jest-fetch-mock';

import alertCaller from '@core/app/actions/alert-caller';
import NS from '@core/app/constants/namespaces';
import undoManager from '@core/app/svgedit/history/undoManager';
import { importDxfFromText } from '@core/app/svgedit/operations/import/importDxfFromClipboard';
import { ensureModeForImport } from '@core/app/svgedit/operations/import/innerEngravingGate';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import updateElementColor from '@core/helpers/color/updateElementColor';
import imageData from '@core/helpers/image-data';
import type { IImageDataResult } from '@core/interfaces/IImage';

import { pasteWithDefaultPosition } from '../actions/paste';

import { pasteClipboardData } from './pasteEvent';

let mockCanvasId: string;
let mockLayer: SVGGElement;

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => mockCanvasId,
  getCurrentLayerElement: () => mockLayer,
}));
jest.mock('@core/app/svgedit/operations/import/importDxfFromClipboard', () => ({
  importDxfFromText: jest.fn(),
  looksLikeDxfText: (text: string) => text === 'DXF',
}));
jest.mock('@core/app/svgedit/operations/import/innerEngravingGate', () => ({ ensureModeForImport: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: jest.fn() }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/image-data', () => jest.fn());
jest.mock('../actions/paste', () => ({ pasteWithDefaultPosition: jest.fn() }));

const svgCanvas = {
  addSvgElementFromJson: jest.fn(),
  call: jest.fn(),
  getNextId: jest.fn(() => 'pasted'),
};
const handleFile = jest.fn();
const paste = (data: Record<string, string>, files?: File[]) =>
  pasteClipboardData(
    {
      files,
      getData: (type: string) => data[type],
      types: [...Object.keys(data), ...(files ? ['Files'] : [])],
    } as unknown as DataTransfer,
    svgCanvas,
    handleFile,
  );
const html = { 'text/html': '<img src="data:image/png;base64,WA==">' };
const decoded = { canvas: { height: 5, width: 12 }, pngBase64: 'data:image/png;base64,PREVIEW' } as IImageDataResult;

describe('canvas paste event', () => {
  const { createObjectURL, revokeObjectURL } = URL;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.mockResponse('image');
    URL.createObjectURL = jest.fn(() => 'blob:pasted');
    URL.revokeObjectURL = jest.fn();
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"/></svg>';
    mockCanvasId = 'c0';
    mockLayer = document.querySelector('g')!;
    svgCanvas.addSvgElementFromJson.mockImplementation(() =>
      mockLayer.appendChild(document.createElementNS(NS.SVG, 'image')),
    );
    jest.mocked(isInnerEngravingActive).mockReturnValue(false);
    jest.mocked(imageData).mockImplementation(async (_source, opts) => opts.onComplete!(decoded));
  });

  afterEach(() => {
    fetchMock.resetMocks();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  });

  it('uses event BX text and preserves empty and rich-text fallbacks', async () => {
    await paste({ 'text/plain': 'BX clip:payload' });
    expect(pasteWithDefaultPosition).toHaveBeenCalledWith(undefined, undefined, 'BX clip:payload');
    await pasteClipboardData(null, svgCanvas, handleFile);
    await paste({ 'text/html': '<b>Hello</b>' });
    expect(pasteWithDefaultPosition).toHaveBeenCalledTimes(3);
    expect(pasteWithDefaultPosition).toHaveBeenLastCalledWith();
  });

  it('still handles image markup when the file flavor has no readable files', async () => {
    await paste(html, []);
    expect(svgCanvas.addSvgElementFromJson).toHaveBeenCalledTimes(1);
    expect(handleFile).not.toHaveBeenCalled();
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });

  it('does not start decoding on a locked layer', async () => {
    mockLayer.setAttribute('data-lock', 'true');
    await paste(html);
    expect(imageData).not.toHaveBeenCalled();
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });

  it.each(['document', 'root', 'canvas'])('does not start a second file on a replacement %s', async (kind) => {
    const files = [new File([], 'a.svg'), new File([], 'b.png')];

    handleFile.mockImplementationOnce(async () => {
      if (kind === 'document') notifyDocumentReplaced();

      if (kind === 'root') document.body.innerHTML = '<svg id="svgcontent"/>';

      if (kind === 'canvas') mockCanvasId = 'c1';
    });
    await paste(html, files);
    expect(handleFile).toHaveBeenCalledTimes(1);
    expect(imageData).not.toHaveBeenCalled();
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });

  it('allows a first imported SVG to create a new current layer for the rest of the files', async () => {
    handleFile.mockImplementationOnce(async () => {
      mockLayer = document.createElementNS(NS.SVG, 'g');
      document.getElementById('svgcontent')!.appendChild(mockLayer);
    });
    await paste({}, [new File([], 'a.svg'), new File([], 'b.png')]);
    expect(handleFile).toHaveBeenCalledTimes(2);
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });

  it('checks the destination before sending downloaded HTML to a 3D document', async () => {
    const pending = paste(html);

    notifyDocumentReplaced();
    jest.mocked(isInnerEngravingActive).mockReturnValue(true);
    await pending;
    expect(handleFile).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });

  it.each(['document', 'root', 'canvas', 'layer', 'lock', 'hidden'])(
    'discards a decoded image after the %s changes',
    async (kind) => {
      jest.mocked(imageData).mockImplementationOnce(async (_source, opts) => {
        if (kind === 'document') notifyDocumentReplaced();

        if (kind === 'root') document.body.innerHTML = '<svg id="svgcontent"/>';

        if (kind === 'canvas') mockCanvasId = 'c1';

        if (kind === 'layer') mockLayer = document.createElementNS(NS.SVG, 'g');

        if (kind === 'lock') mockLayer.setAttribute('data-lock', 'true');

        if (kind === 'hidden') mockLayer.setAttribute('display', 'none');

        await opts.onComplete!(decoded);
      });
      await paste(html);
      expect(svgCanvas.addSvgElementFromJson).not.toHaveBeenCalled();
      expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pasted');
      expect(alertCaller.popUp).not.toHaveBeenCalled();
    },
  );

  it.each(['network', 'http', 'decode'])('reports a %s error once without pasting old artwork', async (kind) => {
    if (kind === 'network') fetchMock.mockRejectOnce(new Error('offline'));

    if (kind === 'http') fetchMock.mockResponseOnce('', { status: 404 });

    if (kind === 'decode') {
      jest.mocked(imageData).mockImplementationOnce(async (_source, opts) => opts.onError?.(new Error('decode')));
    }

    await paste(html);
    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
    expect(svgCanvas.addSvgElementFromJson).not.toHaveBeenCalled();

    if (kind === 'decode') expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pasted');
  });

  it('preserves the 2D size and original and creates one reversible change', async () => {
    await paste(html);
    expect(svgCanvas.addSvgElementFromJson).toHaveBeenCalledWith({
      attr: expect.objectContaining({
        height: 5,
        origImage: 'blob:pasted',
        width: 12,
        'xlink:href': decoded.pngBase64,
      }),
      element: 'image',
    });
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);

    const cmd = jest.mocked(undoManager.addCommandToHistory).mock.calls[0][0];

    cmd.unapply(undefined);
    expect(mockLayer.childElementCount).toBe(0);
    cmd.apply(undefined);
    expect(mockLayer.childElementCount).toBe(1);
  });

  it('uses the natural frame and pastes embedded images as one undoable edit', async () => {
    jest
      .mocked(imageData)
      .mockImplementationOnce(async (_source, opts) =>
        opts.onComplete!({ ...decoded, naturalSize: { height: 300, width: 3000 } }),
      );
    await paste({ 'text/html': html['text/html'] + "<img src='data:image/png;base64,QQ=='>" });
    expect(svgCanvas.addSvgElementFromJson).toHaveBeenCalledTimes(2);
    expect(imageData).toHaveBeenCalledTimes(2);
    expect(updateElementColor).toHaveBeenCalledTimes(2);
    for (const child of Array.from(mockLayer.children)) {
      expect(updateElementColor).toHaveBeenCalledWith(child, { grayscalePrepared: true });
    }
    expect(svgCanvas.addSvgElementFromJson.mock.calls[0][0].attr).toMatchObject({ height: 300, width: 3000 });
    expect(svgCanvas.addSvgElementFromJson.mock.calls[1][0].attr).toMatchObject({ x: 3000 });
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);

    const cmd = jest.mocked(undoManager.addCommandToHistory).mock.calls[0][0];

    cmd.unapply(undefined);
    expect(mockLayer.childElementCount).toBe(0);
    cmd.apply(undefined);
    expect(mockLayer.childElementCount).toBe(2);
  });

  it('prepares full-color previews serially without a grayscale conversion or a second color pass', async () => {
    mockLayer.setAttribute('data-fullcolor', '1');
    await paste({ 'text/html': html['text/html'].repeat(2) });
    expect(imageData).toHaveBeenCalledTimes(2);
    expect(imageData).toHaveBeenCalledWith('blob:pasted', expect.objectContaining({ grayscale: undefined }));
    expect(updateElementColor).not.toHaveBeenCalled();
    expect(mockLayer.querySelectorAll('image[data-fullcolor="1"][display-fullcolor="1"]')).toHaveLength(2);
  });

  it('drops the prepared preview if the layer changes color mode during decode', async () => {
    jest.mocked(imageData).mockImplementationOnce(async (_source, opts) => {
      mockLayer.setAttribute('data-fullcolor', '1');
      await opts.onComplete!(decoded);
    });
    await paste(html);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pasted');
    expect(svgCanvas.addSvgElementFromJson).not.toHaveBeenCalled();
  });

  it('releases an unfinished multi-image paste on a document switch', async () => {
    jest.mocked(imageData).mockImplementationOnce(async (_source, opts) => opts.onComplete!(decoded));
    jest.mocked(imageData).mockImplementationOnce(async (_source, opts) => {
      notifyDocumentReplaced();
      await opts.onComplete!(decoded);
    });
    await paste({ 'text/html': html['text/html'].repeat(2) });
    expect(svgCanvas.addSvgElementFromJson).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('keeps HTML photos on the 3D file route', async () => {
    jest.mocked(isInnerEngravingActive).mockReturnValue(true);
    await paste(html);
    expect(handleFile).toHaveBeenCalledWith(expect.objectContaining({ name: 'clipboard-image.png' }));
    expect(imageData).not.toHaveBeenCalled();
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });

  it('keeps the DXF gate and allows its deliberate document change', async () => {
    jest.mocked(isInnerEngravingActive).mockReturnValue(true);
    jest
      .mocked(ensureModeForImport)
      .mockResolvedValueOnce(false)
      .mockImplementationOnce(async () => {
        notifyDocumentReplaced();

        return true;
      });
    jest.mocked(importDxfFromText).mockResolvedValueOnce(true);
    await paste({ 'text/plain': 'DXF' });
    expect(importDxfFromText).not.toHaveBeenCalled();
    await paste({ 'text/plain': 'DXF' });
    expect(importDxfFromText).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).not.toHaveBeenCalled();
    expect(pasteWithDefaultPosition).not.toHaveBeenCalled();
  });
});
