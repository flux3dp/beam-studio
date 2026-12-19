const mockEmbedImage = jest.fn();
const mockPrepare = jest.fn();
const mockConvertGradients = jest.fn();
const mockResetDrawing = jest.fn();
const mockResetLayers = jest.fn();
const mockResync = jest.fn();
const mockSelectLayers = jest.fn();
const mockClearSelection = jest.fn();
const mockReselect = jest.fn();
let mockContent: Element;
let mockSelected: Element;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (svg: unknown) => void) =>
    callback({
      Canvas: {
        convertGradients: (...args: unknown[]) => mockConvertGradients(...args),
        embedImage: (url: string) => mockEmbedImage(url),
        getContentElem: () => mockContent,
        getHref: (image: Element) => image.getAttribute('href'),
        prepareSvg: (...args: unknown[]) => mockPrepare(...args),
        resetCurrentDrawing: (...args: unknown[]) => mockResetDrawing(...args),
        setContentElem: (element: Element) => {
          mockContent = element;
        },
      },
      Edit: {
        browser: { isGecko: () => false },
        path: { clearData: jest.fn() },
        transformlist: { resetListMap: jest.fn() },
      },
    }),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => 'previous',
  getSelectedLayers: () => ['previous'],
  identifyLayers: jest.fn(),
  reset: (...args: unknown[]) => mockResetLayers(...args),
  resync: (...args: unknown[]) => mockResync(...args),
  setSelectedLayers: (...args: unknown[]) => mockSelectLayers(...args),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: () => mockClearSelection(),
  getSelectedElements: () => [mockSelected],
  multiSelect: (...args: unknown[]) => mockReselect(...args),
}));
jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({ selectorParentGroup: document.getElementById('selectors') }),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn() }));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/fonts/fontHelper', () => ({}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import setSvgContent from './setSvgContent';

describe('replacing a project SVG', () => {
  const scene = '<svg xmlns="http://www.w3.org/2000/svg"><circle id="new"/></svg>';
  let original: Element;

  beforeEach(() => {
    jest.clearAllMocks();
    window.svgedit.transformlist ??= { removeElementFromListMap: () => {} };
    document.body.innerHTML = '<svg id="svgroot"><svg id="svgcontent"><rect id="old"/></svg><g id="selectors"/></svg>';
    original = document.getElementById('svgcontent')!;
    mockContent = original;
    mockSelected = document.getElementById('old')!;
    useCanvasesStore.setState({ activeCanvasId: 'canvas2' });
  });

  test('embeds external links but skips images that are already data URLs', () => {
    setSvgContent(`<svg xmlns="http://www.w3.org/2000/svg">
      <image href="data:image/png;base64,AAAA"/>
      <image href="external.png"/>
    </svg>`);
    expect(mockEmbedImage.mock.calls).toEqual([['external.png']]);
  });

  test('rejects invalid XML without clearing the selection or touching the drawing', () => {
    expect(setSvgContent('<svg>')).toBeNull();
    expect(mockPrepare).not.toHaveBeenCalled();
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(mockContent).toBe(original);
  });

  test('restores the original DOM node, canvas pointer, active layers and selection after a late error', () => {
    mockConvertGradients.mockImplementationOnce(() => {
      throw new Error('cannot convert');
    });

    expect(setSvgContent(scene)).toBeNull();
    expect(document.getElementById('svgcontent')).toBe(original);
    expect(document.getElementById('new')).toBeNull();
    expect(document.getElementById('old')).toBe(mockSelected);
    expect(mockContent).toBe(original);
    expect(mockResetDrawing).toHaveBeenLastCalledWith(original);
    expect(mockResetLayers).toHaveBeenLastCalledWith(original);
    expect(mockResync).toHaveBeenCalledWith('canvas2');
    expect(mockSelectLayers).toHaveBeenCalledWith(['previous'], 'previous');
    expect(mockReselect).toHaveBeenCalledWith([mockSelected]);
  });

  test('unwinds an unpublished successful swap when a later project step fails', () => {
    const command = setSvgContent(scene);

    expect(document.getElementById('new')?.parentElement).toBe(mockContent);
    expect(original.isConnected).toBe(false);
    command!.unapply(undefined);
    expect(document.getElementById('svgcontent')).toBe(original);
    expect(mockContent).toBe(original);
    expect(mockReselect).toHaveBeenCalledWith([mockSelected]);
  });
});
