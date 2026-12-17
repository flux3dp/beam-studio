import { useDocumentStore } from '@core/app/stores/documentStore';
import { copyForBackgroundSave } from '@core/app/svgedit/selection/tempGroupFreeScene';
import i18n from '@core/helpers/i18n';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';

const mockSerialize = jest.fn();
const mockWrite = jest.fn();
const mockWeb = jest.fn();

jest.mock('@core/implementations/dialog', () => ({ writeFileDialog: (content: () => Blob) => mockWrite(content) }));
jest.mock('@core/helpers/is-web', () => () => mockWeb());

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (value: unknown) => void) =>
    callback({ Canvas: { getSvgString: (options: unknown) => mockSerialize(options) } }),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCanvasLayers: () => [
    {
      getGroup: () => document.querySelector('g.layer'),
      isVisible: () => document.querySelector('g.layer')?.getAttribute('display') !== 'none',
    },
  ],
}));
jest.mock('@core/app/stores/variableText', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/app/svgedit/symbolDef/editMode/store', () => ({}));
jest.mock('@core/helpers/file/export/utils/common', () => ({ getDefaultFileName: () => 'File' }));
jest.mock('@core/helpers/image/webFontFaceCss', () => ({ buildWebFontFaceCss: async () => '' }));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/app/components/dialogs/CodeGenerator/svgOperation', () => ({}));
jest.mock('@core/app/components/dialogs/CodeGenerator/QRCodePreview', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/svgedit/text/textactions', () => ({}));
jest.mock('@core/app/svgedit/text/textedit', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/helpers/layer/layer-helper', () => ({}));

import { exportPages } from './exportPages';

beforeEach(() => {
  jest.clearAllMocks();
  useDocumentStore.setState({ workarea: 'fpm1' });
});

afterEach(() => {
  document.body.replaceChildren();
});

test.each([false, true])('checks visible variable text on the restored page, multi-selection %p', async (selected) => {
  const items =
    '<text data-original-layer="Front" data-vt-type="2"><tspan>YYYY-MM-DD</tspan></text><rect data-original-layer="Front"/>';

  document.body.innerHTML = `<svg id="svgcontent">
    <g class="layer"><title>Front</title>${selected ? '' : items}</g>
    ${selected ? '<g data-tempgroup="true">' + items + '</g>' : ''}
  </svg>`;

  const root = document.getElementById('svgcontent')!;
  const before = root.outerHTML;
  const source = {
    activeCanvasId: 'c0',
    canvases: [
      { id: 'c0', name: 'Front' },
      { id: 'c1', name: 'Back' },
    ],
    height: 1100,
    root,
    valid: () => true,
    width: 1100,
  };
  const signal = Object.assign(new AbortController().signal, { throwIfAborted: jest.fn() });
  const render = () => exportPages(source, new Set(['c0']), jest.fn(), signal);

  jest.mocked(svgStringToCanvas).mockRejectedValue(new Error('Reached rasterizer'));
  mockSerialize.mockImplementation(() => new XMLSerializer().serializeToString(copyForBackgroundSave(root, 'Front')));
  await expect(render()).rejects.toThrow(i18n.lang.topbar.menu.export_canvases_variable);
  expect(svgStringToCanvas).not.toHaveBeenCalled();
  expect(root.outerHTML).toBe(before);

  root.querySelector('g.layer')!.setAttribute('display', 'none');
  await expect(render()).rejects.toThrow('Reached rasterizer');
  expect(mockSerialize).toHaveBeenCalledWith({ canvasId: 'c0', keepEditing: true });
});

const prepareExport = (contents: string) => {
  const source = {
    activeCanvasId: 'a',
    canvases: [{ id: 'a', name: 'Page' }],
    height: 100,
    root: document.createElement('div'),
    valid: jest.fn(() => true),
    width: 100,
  };
  const signal = Object.assign(new AbortController().signal, { throwIfAborted: jest.fn() });
  const canvas = document.createElement('canvas');

  canvas.toBlob = (callback) => callback({ arrayBuffer: async () => new Uint8Array([1, 2]).buffer } as Blob);
  mockSerialize.mockReturnValue(`<svg xmlns="http://www.w3.org/2000/svg">${contents}</svg>`);
  jest.mocked(svgStringToCanvas).mockResolvedValue(canvas);
  mockWrite.mockResolvedValue('File.zip');
  mockWeb.mockReturnValue(false);

  return { run: () => exportPages(source, new Set(['a']), jest.fn(), signal), source };
};

test('rechecks the document after the native picker before delivering the ZIP', async () => {
  const { run, source } = prepareExport('<g class="layer"><rect/></g>');

  mockWrite.mockImplementationOnce((content) => {
    source.valid.mockReturnValue(false);
    content();

    return 'File.zip';
  });
  await expect(run()).rejects.toThrow(i18n.lang.topbar.menu.export_canvases_changed);
});

test('distinguishes native picker cancellation from a web download returning null', async () => {
  const { run } = prepareExport('<g class="layer"><rect/></g>');

  mockWrite.mockResolvedValue(null);
  await expect(run()).resolves.toBe(false);
  mockWeb.mockReturnValue(true);
  await expect(run()).resolves.toBe(true);
});

test('a broken symbol on a hidden layer does not block visible pages', async () => {
  const { run } = prepareExport(
    '<g class="layer" display="none"><use href="#absent"/></g><g class="layer"><rect/></g>',
  );

  await run();
  expect(mockWrite).toHaveBeenCalledTimes(1);
  await expect(prepareExport('<g class="layer"><use href="#absent"/></g>').run()).rejects.toThrow();
});

test('checks variable text in a referenced original behind a preview symbol', async () => {
  const { run } = prepareExport(
    '<defs><symbol id="thumb" data-origin-symbol="orig"/><symbol id="orig"><text data-vt-type="2">YYYY</text></symbol></defs>' +
      '<g class="layer"><use href="#thumb"/></g>',
  );

  await expect(run()).rejects.toThrow(i18n.lang.topbar.menu.export_canvases_variable);
  expect(svgStringToCanvas).not.toHaveBeenCalled();
});

test('a broken use in a visible clipping path cannot silently blank a PNG', async () => {
  const clip = '<defs><clipPath id="window"><use href="#absent"/></clipPath></defs>';

  await expect(
    prepareExport(clip + '<g class="layer"><rect width="20" height="20" clip-path="url(#window)"/></g>').run(),
  ).rejects.toThrow('Unresolved canvas reference');
  expect(mockWrite).not.toHaveBeenCalled();
  await prepareExport(clip + '<g class="layer"><rect width="20" height="20"/></g>').run();
  expect(mockWrite).toHaveBeenCalledTimes(1);
});
