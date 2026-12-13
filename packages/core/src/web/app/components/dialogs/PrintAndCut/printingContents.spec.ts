import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { href } from '@core/app/svgedit/bitmapInstances/model';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import { restoreOriginalColors } from '@core/helpers/image/originalColors';
import { svgStringToCanvas } from '@core/helpers/image/svgStringToCanvas';
import * as layerConfig from '@core/helpers/layer/layer-config-helper';

import { PrintAndCutCanvasManager } from './CanvasManager';
import { usePrintAndCutStore } from './store';
import { collectCanvasContents } from './utils/collectContents';
import { clearRasterCache, computeContourPathD } from './utils/computeContourPathD';
import { getContourPathElements } from './utils/contourElements';
import { exportPrintAndCutPdf } from './utils/exportPdf';
import { matchPrintingContents } from './utils/printingContentsSnapshot';

const mockImageContour = jest.fn(async () => ({ contours: [] }));
const mockRevert = jest.fn();
const mockWriteFile = jest.fn();
const mockAddImage = jest.fn();
const mockSwitch = jest.fn((run) => run());
const mockBox = { height: 50, width: 100, x: 12, y: 13 };

jest.mock('jspdf', () => jest.fn(() => ({ addImage: mockAddImage })));
jest.mock('@core/app/svgedit/autoAlign/imageContourDetection', () => ({ setPaused: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer'))
      .filter((group) => isLayerOnCanvas(group))
      .map((group) => ({ getGroup: () => group })),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: jest.fn((elem: Element) => (elem.closest('[display="none"]') ? { height: 0, width: 0 } : mockBox)),
  getBBoxFromElements: () => mockBox,
}));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 300, minY: 0, width: 400 }));
jest.mock(
  '@core/app/widgets/FullWindowPanel/EmbeddedCanvasManager',
  () =>
    class {
      root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    },
);
jest.mock('@core/helpers/api/open-cv', () => () => ({ imageContour: mockImageContour }));
jest.mock('@core/helpers/clipper/clipper', () => jest.fn());
jest.mock('@core/helpers/clipper/getClipperLib', () => jest.fn());
jest.mock('@core/helpers/clipper/offset/buildSvgPathD', () => ({ buildSvgPathD: jest.fn() }));
jest.mock('@core/helpers/symbol-helper/getMaxStrokeWidth', () => (layer: Element) => {
  // The real measurement consolidates the use transform list in place.
  layer.querySelector('use')?.setAttribute('transform', 'matrix(-1 0 0 1 0 0)');

  return 4;
});
jest.mock('@core/helpers/file/export/utils/common', () => ({
  getDefaultFileName: () => 'print',
  switchSymbolWrapper: (run: () => unknown) => mockSwitch(run),
}));
jest.mock('@core/helpers/image/svgStringToCanvas', () => ({ svgStringToCanvas: jest.fn() }));
jest.mock('@core/helpers/image/webFontFaceCss', () => ({ buildWebFontFaceCss: async () => '<style>/*font*/</style>' }));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('@core/helpers/system-helper', () => ({ isMac: () => false }));
jest.mock('@core/helpers/variableText', () => ({ convertVariableText: async () => mockRevert }));
jest.mock('@core/implementations/dialog', () => ({ writeFileDialog: () => mockWriteFile() }));

class Preview extends PrintAndCutCanvasManager {
  getScene = () => this.svgcontent;
}

const display = 'data:image/png;base64,AAAA';
const original = 'data:image/png;base64,BBBB';

beforeEach(() => {
  jest.clearAllMocks();
  clearRasterCache();
  jest.spyOn(layerConfig, 'getData').mockImplementation((group) => Number(group?.getAttribute('data-module')));
  document.body.innerHTML = `<svg id="svgcanvas">
    <svg id="svg_defs"><defs>
      <symbol id="0007" data-bitmap="1"><image id="pixels" href="${display}" /></symbol>
      <symbol id="123.a" data-origin-symbol="12:vec"><image href="blob:proxy" /></symbol>
      <symbol id="12:vec"><path d="M1 2L3 4" /></symbol>
      <symbol id="unused"><image href="blob:unused"/></symbol>
    </defs></svg>
    <svg id="svgcontent">
      <g class="layer" id="art" data-module="-1" display="none" data-pnc-hidden="1" clip-path="url(#canvasClip)">
        <g id="print" transform="translate(5 6)">
          <use data-bitmap="1" id="a" href="#0007" transform="scale(-1 1)" filter="url(#red)"/>
          <use data-bitmap="1" id="b" xlink:href="#0007" width="27" height="33"/>
          <image id="photo" href="${display}"/>
          <use id="design" href="#123.a"/>
        </g>
      </g>
      <g class="layer" id="manual" display="none" data-module="-1"><image id="other" href="blob:hidden"/></g>
      <g class="layer" id="laser" data-module="1"><use id="cut" xlink:href="#123.a"/></g>
      <g class="layer" id="generated" data-module="-1" data-pnc-cut="1"><path id="output"/></g>
    </svg>
  </svg>`;
  document.getElementById('pixels')!.setAttribute('origImage', original);
  document.getElementById('photo')!.setAttribute('origImage', original);
  document.getElementById('other')!.setAttribute('origImage', 'blob:hidden');
  jest.mocked(svgStringToCanvas).mockResolvedValue(document.createElement('canvas'));
  mockWriteFile.mockResolvedValue('/tmp/print.pdf');
  usePrintAndCutStore.getState().init(collectCanvasContents());
});

afterEach(() => {
  jest.restoreAllMocks();
  document.body.innerHTML = '';
});

const expectDesign = (scene: Document | SVGSVGElement) => {
  expect(scene.getElementById('art')!.hasAttribute('display')).toBe(false);
  expect(scene.getElementById('art')!.hasAttribute('clip-path')).toBe(false);
  expect(scene.getElementById('print')!.getAttribute('transform')).toBe('translate(5 6)');
  expect(scene.getElementById('a')!.getAttribute('transform')).toBe('scale(-1 1)');
  expect(scene.getElementById('b')!.getAttribute('width')).toBe('27');
  for (const id of ['a', 'b', 'photo']) {
    const image = scene.getElementById(id)!;

    expect(image.tagName).toBe('image');
    expect(image.hasAttribute('filter')).toBe(false);
    expect(image.getAttribute('href') || href(image)).toBe(original);
  }
  expect(scene.getElementById('design')!.getAttribute('href') || href(scene.getElementById('design')!)).toBe('#12:vec');
  for (const id of ['manual', 'laser', 'generated', 'foreign']) expect(scene.getElementById(id)).toBeNull();
};

it('renders the same grouped originals and vector IDs in the preview and the printable sheet', async () => {
  const before = document.body.innerHTML;
  const preview = new Preview();

  preview.renderContent();
  expectDesign(preview.getScene());

  await expect(exportPrintAndCutPdf()).resolves.toBe(true);

  const xml = jest.mocked(svgStringToCanvas).mock.calls[0][0];
  const scene = new DOMParser().parseFromString(xml, 'image/svg+xml');

  expect(scene.querySelector('parsererror')).toBeNull();
  expectDesign(scene);
  expect(scene.getElementById('12:vec')).not.toBeNull();
  expect(xml).not.toContain('blob:');
  expect(xml).toContain('/*font*/');
  expect(scene.querySelectorAll('circle[fill="#000"]')).toHaveLength(4);
  expect(mockAddImage).toHaveBeenCalledWith(expect.any(String), 'PNG', 9, 9, 36, 31);
  expect(mockSwitch).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  expect(document.body.innerHTML).toBe(before);
});

it.each(['0007', '123.a', '12:vec'])('resolves the literal contour fragment #%s from frozen markup', (id) => {
  const preview = new Preview({ isResume: true, printingContentsElementIds: [] });

  preview.renderContent();
  preview.setContourLayerPaths(getContourPathElements([`<g><use href="#${id}"/></g>`], 'laser'));

  const contour = preview.getScene().querySelector('use[stroke]')!;

  expect(contour.getAttribute('href') || href(contour)).toBe(id === '123.a' ? '#12:vec' : '#' + id);
});

it('prefers a detached scene’s own sources even when another file has the same IDs', () => {
  const defs = document.querySelector('defs')!.cloneNode(true) as SVGDefsElement;

  defs.querySelector('image')!.setAttribute('origImage', 'data:image/png;base64,CCCC');
  defs.insertAdjacentHTML('beforeend', '<g><use href="#0007" data-bitmap="1"/><use href="external.svg#12:vec"/></g>');
  restoreOriginalColors(defs);
  expect(href(defs.querySelector('g image')!)).toBe('data:image/png;base64,CCCC');
  expect(href(defs.querySelector('g use')!)).toBe('external.svg#12:vec');
  expect(document.getElementById('pixels')).toHaveAttribute('origImage', original);
});

it('resumes the printed top-level group but ignores additions and a tagged layer on a different canvas', () => {
  useCanvasesStore.setState({
    activeCanvasId: 'c0',
    canvases: [
      { id: 'c0', name: 'Front' },
      { id: 'c1', name: 'Back' },
    ],
  });
  document
    .getElementById('svgcontent')!
    .insertAdjacentHTML(
      'beforeend',
      '<g class="layer" id="foreign" data-canvas-id="c1" data-module="-1" display="none" data-pnc-hidden="1"><path id="back"/></g>',
    );
  document.getElementById('art')!.insertAdjacentHTML('beforeend', '<path id="new"/>');

  const before = document.body.innerHTML;
  const match = matchPrintingContents(usePrintAndCutStore.getState().printingContentsElements);

  expect(match).toEqual({ isPrintingContentsChanged: false, printingContentsElementIds: ['print'] });

  const preview = new Preview({ ...match, isResume: true });

  preview.renderContent();
  expect(preview.getScene().getElementById('new')).toBeNull();
  expect(preview.getScene().getElementById('foreign')).toBeNull();
  expect(preview.getScene().getElementById('print')).not.toBeNull();
  expect(document.body.innerHTML).toBe(before);
});

it.each(['svg_defs', 'laser', 'generated', 'print'])(
  'rejects a recycled ID under %s outside the printed artwork',
  (parent) => {
    const group = document.getElementById('print')!;

    group.id = 'new';
    document.getElementById(parent === 'print' ? 'new' : parent)!.insertAdjacentHTML('beforeend', '<g id="print"/>');
    expect(matchPrintingContents(usePrintAndCutStore.getState().printingContentsElements)).toEqual({
      isPrintingContentsChanged: true,
      printingContentsElementIds: [],
    });
  },
);

it('restores temporarily shown layers even if measuring the saved artwork throws', () => {
  jest.mocked(getBBox).mockImplementationOnce(() => {
    throw new Error('bad geometry');
  });
  expect(() => matchPrintingContents(usePrintAndCutStore.getState().printingContentsElements)).toThrow('bad geometry');
  expect(document.getElementById('art')).toHaveAttribute('display', 'none');
  expect(document.getElementById('manual')).toHaveAttribute('display', 'none');
});

it('rejects an unresolved shared source before writing and can retry without mutating the document', async () => {
  document.getElementById('design')!.remove();

  const source = document.getElementById('0007')!;
  const defs = source.parentElement!;

  source.remove();
  await expect(exportPrintAndCutPdf()).rejects.toThrow();
  expect(mockWriteFile).not.toHaveBeenCalled();
  expect(mockRevert).toHaveBeenCalledTimes(1);
  defs.appendChild(source);

  const before = document.body.innerHTML;

  jest.mocked(svgStringToCanvas).mockRejectedValueOnce(new Error('decode'));
  await expect(exportPrintAndCutPdf()).rejects.toThrow('decode');
  await expect(exportPrintAndCutPdf()).resolves.toBe(true);
  expect(mockRevert).toHaveBeenCalledTimes(3);
  expect(mockWriteFile).toHaveBeenCalledTimes(1);
  expect(document.body.innerHTML).toBe(before);
});

it('does not open the save dialog for the previous document after a slow raster finishes', async () => {
  document.getElementById('design')!.remove();
  jest.mocked(svgStringToCanvas).mockImplementationOnce(async () => {
    notifyDocumentReplaced();

    return document.createElement('canvas');
  });
  await expect(exportPrintAndCutPdf()).resolves.toBe(false);
  expect(mockWriteFile).not.toHaveBeenCalled();
});

it('retries a failed outline render at the original padded size, without changing the shared live scene', async () => {
  const before = document.body.innerHTML;
  const canvas = document.createElement('canvas');

  jest.spyOn(canvas, 'toBlob').mockImplementation((done) => done(new Blob()));
  jest.mocked(svgStringToCanvas).mockRejectedValueOnce(new Error('decode')).mockResolvedValueOnce(canvas);
  await computeContourPathD(mockBox, 2);
  expect(mockImageContour).not.toHaveBeenCalled();
  await computeContourPathD(mockBox, 2);
  await computeContourPathD(mockBox, 3);
  expect(mockImageContour).toHaveBeenCalledTimes(1);
  expect(svgStringToCanvas).toHaveBeenCalledTimes(2);
  expect(svgStringToCanvas).toHaveBeenLastCalledWith(expect.any(String), 104, 54);

  const xml = jest.mocked(svgStringToCanvas).mock.calls[1][0];
  const scene = new DOMParser().parseFromString(xml, 'image/svg+xml');

  expect(scene.querySelector('parsererror')).toBeNull();
  expect(scene.documentElement.getAttribute('viewBox')).toBe('10 11 104 54');
  expect(scene.getElementById('0007')).not.toBeNull();
  expect(scene.getElementById('12:vec')).not.toBeNull();
  expect(scene.getElementById('art')!.hasAttribute('display')).toBe(false);
  expect(scene.getElementById('manual')).toBeNull();
  expect(mockSwitch).not.toHaveBeenCalled();
  expect(mockRevert).toHaveBeenCalledTimes(2);
  expect(document.body.innerHTML).toBe(before);
});

it('does not report success to a new document when replacement happens inside the file dialog', async () => {
  mockWriteFile.mockImplementationOnce(async () => {
    notifyDocumentReplaced();

    return '/tmp/print.pdf';
  });
  await expect(exportPrintAndCutPdf()).resolves.toBe(false);
});

it('embeds one shared original once even when the group and the sheet contain copies', async () => {
  document.getElementById('pixels')!.setAttribute('origImage', 'blob:shared');
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    blob: async () => new Blob(['abc'], { type: 'image/png' }),
    ok: true,
  } as Response);
  usePrintAndCutStore.getState().setGrid({ gridColumns: 2 });
  await exportPrintAndCutPdf();

  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('blob:shared');

  const xml = jest.mocked(svgStringToCanvas).mock.calls[0][0];
  const scene = new DOMParser().parseFromString(xml, 'image/svg+xml');

  expect(xml).not.toContain('blob:');
  for (const id of ['a', 'b']) expect(href(scene.getElementById(id)!)).toBe('data:image/png;base64,YWJj');
  expect(scene.querySelector('use[href="#print-and-cut-pdf-design"]')?.getAttribute('transform')).toBe(
    'translate(200, 0)',
  );
});
