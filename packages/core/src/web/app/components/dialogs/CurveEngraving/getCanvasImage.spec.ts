import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { blobUrlToDataUrl } from '@core/helpers/image/originalColors';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';

import getCanvasImage from './getCanvasImage';

jest.mock('@core/app/svgedit/workarea', () => ({ height: 100, width: 120 }));
jest.mock('@core/helpers/image/originalColors', () => ({ blobUrlToDataUrl: jest.fn() }));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/image/webFontFaceCss', () => ({ buildWebFontFaceCss: async () => '<style>/*font*/</style>' }));

const original = globalThis.createImageBitmap;

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = `<svg id="svgcanvas">
    <svg id="svg_defs"><defs>
      <symbol id="7.a" data-bitmap="1"><image href="blob:good" /></symbol>
      <symbol id="0.cover" data-origin-symbol="12:vector"><image href="blob:expired"/></symbol>
      <symbol id="12:vector"><path d="M1 1L2 2" /></symbol>
      <symbol id="unused"><image href="blob:expired"/></symbol>
    </defs></svg>
    <svg id="svgcontent">
      <metadata class="beam-canvases">{}</metadata>
      <g class="layer" id="front"><image href="blob:expired"/></g>
      <g class="layer" id="back" data-canvas-id="c1">
        <use href="#7.a" data-bitmap="1"/><use href="#7.a" data-bitmap="1"/>
        <use href="#0.cover"/><image href="blob:good"/>
      </g>
    </svg></svg>`;
  globalThis.createImageBitmap = jest.fn();
  useCanvasesStore.setState({
    activeCanvasId: 'c1',
    canvases: [
      { id: 'c0', name: 'Front' },
      { id: 'c1', name: 'Back' },
    ],
  });
  jest.mocked(blobUrlToDataUrl).mockResolvedValue('data:image/png;base64,ABC');
});

afterEach(() => {
  document.body.innerHTML = '';
  globalThis.createImageBitmap = original;
  useCanvasesStore.setState(useCanvasesStore.getInitialState());
});

it('rasterizes only the active canvas, following literal IDs and embedding a shared source once', async () => {
  const before = document.body.innerHTML;

  await getCanvasImage(12, 15, 140, 50);

  expect(svgStringToCanvas).toHaveBeenCalledWith(expect.any(String), 120, 50);

  const xml = jest.mocked(svgStringToCanvas).mock.calls[0][0];
  const scene = new DOMParser().parseFromString(xml, 'image/svg+xml');

  expect(scene.querySelector('parsererror')).toBeNull();
  expect(scene.documentElement.getAttribute('viewBox')).toEqual('12 15 120 50');
  expect(scene.getElementById('back')).toBeTruthy();
  expect(scene.getElementById('front')).toBeNull();
  expect(scene.querySelector('metadata')).toBeNull();
  expect(scene.getElementById('12:vector')).toBeTruthy();
  expect(xml).toContain('#12:vector');
  expect(xml).toContain('/*font*/');
  expect(xml).not.toContain('blob:');
  expect(xml).toContain('data:image/png;base64,ABC');
  expect(blobUrlToDataUrl).toHaveBeenCalledTimes(1);
  expect(blobUrlToDataUrl).toHaveBeenCalledWith('blob:good');
  expect(document.body.innerHTML).toEqual(before);
});

it('rejects a missing placed reference before it can yield a blank preview', async () => {
  document.getElementById('7.a')!.remove();
  await expect(getCanvasImage(0, 0, 40, 40)).rejects.toThrow();
  expect(svgStringToCanvas).not.toHaveBeenCalled();
});

it('skips empty crops', async () => {
  await expect(getCanvasImage(0, 0, 40, 0)).resolves.toBeNull();
  expect(svgStringToCanvas).not.toHaveBeenCalled();
});
