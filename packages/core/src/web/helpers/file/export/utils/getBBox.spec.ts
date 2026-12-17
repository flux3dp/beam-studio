jest.mock('@core/app/svgedit/utils/findDef', () => () => document.getElementById('svg_defs'));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 20, minY: 0, width: 20 }));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { applyCanvasMask, getAppliedCanvasMask } from '@core/app/svgedit/canvases/mask';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';

import workareaManager from '@core/app/svgedit/workarea';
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

  test('job scope excludes zero-repeat vectors and passthrough images without changing the editor', async () => {
    const content = document.querySelector<SVGSVGElement>('#svgcontent')!;

    content.querySelector('#other')!.parentElement!.setAttribute('data-repeat', '0');

    const before = content.innerHTML;

    content.getBBox = () => {
      expect(getAppliedCanvasMask()).toContain('g.layer[data-repeat="0"]');
      expect(getAppliedCanvasMask()).toContain('data-canvas-id="back"');

      return { height: 10, width: 5, x: 1, y: 2 } as DOMRect;
    };
    await getSvgContentActualBBox(false, undefined, 'job');
    expect(getAppliedCanvasMask()).toBe('/* back */');
    expect(content.innerHTML).toBe(before);
    expect(svgStringToCanvas).not.toHaveBeenCalled();
  });

  test('only the active canvas thumbnail measures objects parked in the selection group', async () => {
    const content = document.querySelector<SVGSVGElement>('#svgcontent')!;

    content.querySelectorAll('image').forEach((image) => image.remove());

    const masks: string[] = [];

    content.getBBox = () => {
      masks.push(getAppliedCanvasMask());

      return { height: 10, width: 5, x: 1, y: 2 } as DOMRect;
    };
    await getSvgContentActualBBox(false, 'c0', 'job');
    await getSvgContentActualBBox(false, 'back', 'job');
    expect(masks[0]).toContain('[data-tempgroup="true"]');
    expect(masks[1]).not.toContain('data-tempgroup');
    expect(getAppliedCanvasMask()).toBe('/* back */');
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

  test.each([
    { expected: { height: 1, width: 1, x: 3, y: -5 }, other: { height: 0, width: 0, x: 0, y: 0 } },
    { expected: { height: 4, width: 3, x: 1, y: -8 }, other: { height: 2, width: 1, x: 1, y: -8 } },
  ])('preserves the extent of the last occupied pixel in a top expansion with $other', async ({ expected, other }) => {
    const content = document.querySelector<SVGSVGElement>('#svgcontent')!;
    const pixels = new Uint8ClampedArray(20 * 20 * 4);

    pixels[(5 * 20 + 3) * 4 + 3] = 255;

    const canvas = document.createElement('canvas');

    canvas.width = 20;
    canvas.height = 20;
    jest
      .spyOn(canvas.getContext('2d')!, 'getImageData')
      .mockReturnValue({ data: pixels, height: 20, width: 20 } as ImageData);
    content.getBBox = () => ({ ...other }) as DOMRect;
    jest.mocked(svgStringToCanvas).mockResolvedValueOnce(canvas);

    const originalY = workareaManager.minY;

    try {
      workareaManager.minY = -10;
      expect(await getSvgContentActualBBox(false, 'c0')).toMatchObject(expected);
    } finally {
      workareaManager.minY = originalY;
    }
  });
});
