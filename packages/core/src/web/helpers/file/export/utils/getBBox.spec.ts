jest.mock('@core/app/svgedit/utils/findDef', () => () => document.getElementById('svg_defs'));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 20, minY: 0, width: 20 }));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { applyCanvasMask, getAppliedCanvasMask } from '@core/app/svgedit/canvases/mask';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';

import { getSvgContentActualBBox } from './getBBox';

describe('passthrough measurement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCanvasesStore.setState({
      activeCanvasId: 'back',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'back', name: 'Back' },
      ],
    });
    document.body.innerHTML = `<svg id="svgroot"><defs id="svg_defs"/><svg id="svgcontent">
      <g class="layer">
        <image id="front" data-pass-through="1"/>
        <image id="hidden" data-pass-through="1" display="none"/>
        <image id="visible" data-pass-through="1" display="inline"/>
      </g>
      <g class="layer" data-canvas-id="back"><image id="other" data-pass-through="1"/></g>
    </svg></svg>`;
    applyCanvasMask('/* back */');
  });

  afterEach(() => {
    applyCanvasMask('');
    document.body.innerHTML = '';
  });

  test('restores the mask and all prior display values when the cover measurement throws', async () => {
    const content = document.getElementById('svgcontent') as unknown as SVGSVGElement;
    const before = content.innerHTML;

    content.getBBox = () => {
      expect(document.getElementById('front')?.getAttribute('display')).toBe('none');
      expect(document.getElementById('other')?.hasAttribute('display')).toBe(false);
      throw new Error('failed to measure');
    };

    await expect(getSvgContentActualBBox(true, 'c0')).rejects.toThrow('failed to measure');
    expect(getAppliedCanvasMask()).toBe('/* back */');
    expect(content.innerHTML).toBe(before);
    expect(svgStringToCanvas).not.toHaveBeenCalled();
  });

  test('retains explicit visibility when the passthrough image is serialized', async () => {
    const content = document.getElementById('svgcontent') as unknown as SVGSVGElement;
    const before = content.innerHTML;

    content.getBBox = () => ({ height: 5, width: 4, x: 2, y: 3 }) as DOMRect;
    jest.mocked(svgStringToCanvas).mockResolvedValueOnce(document.createElement('canvas'));
    await getSvgContentActualBBox(false, 'c0');
    expect(content.innerHTML).toBe(before);
    expect(svgStringToCanvas).toHaveBeenCalledWith(expect.stringContaining('display="none"'), 20, 20);
    expect(symbolMaker.switchImageSymbolForAll).not.toHaveBeenCalled();
  });

  test('restores image symbols if building the passthrough SVG fails', async () => {
    const content = document.getElementById('svgcontent') as unknown as SVGSVGElement;

    content.getBBox = () => ({ height: 5, width: 4, x: 2, y: 3 }) as DOMRect;
    Object.defineProperty(document.getElementById('front'), 'outerHTML', {
      get: () => {
        throw new Error('serialization failed');
      },
    });
    await expect(getSvgContentActualBBox(true, 'c0')).rejects.toThrow('serialization failed');
    expect(symbolMaker.switchImageSymbolForAll).toHaveBeenLastCalledWith(true);
    expect(svgStringToCanvas).not.toHaveBeenCalled();
  });
});
