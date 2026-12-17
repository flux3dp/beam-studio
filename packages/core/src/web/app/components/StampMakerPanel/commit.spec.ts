import NS from '@core/app/constants/namespaces';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import { InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';

import { prepareStamp } from './artwork';
import { commitStamp } from './commit';
import { canMakeStamp } from './selection';

const mockHistory = jest.fn();
const mockSelect = jest.fn();
const mockMatrix = {
  a: 0,
  b: 1,
  c: -1,
  d: 0,
  transformPoint: ({ x, y }: DOMPoint) => ({ x: 200 - y, y: 10 + x }),
};
let mockSelected: SVGGraphicsElement;
let mockSource: Blob;
let layer: SVGGElement;

jest.mock('@core/app/svgedit/text/curve/model', () => ({ matrixToCanvas: () => mockMatrix }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (batch: BatchCommand) => mockHistory(batch),
  getRevision: () => 3,
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: () => [mockSelected],
  isTempGroup: () => false,
  selectOnly: (items: SVGElement[]) => mockSelect(items),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ resync: jest.fn(), setSelectedLayers: jest.fn() }));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getUseBBoxByDataXform: () => ({ height: 20, width: 40, x: 0, y: 0 }),
}));
jest.mock('@core/app/svgedit/operations/delete', () => ({
  deleteElements: ([node]: SVGElement[]) => {
    const cmd = new RemoveElementCommand(node, node.nextSibling!, node.parentNode!);

    node.remove();

    return cmd;
  },
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGCanvas: () => ({ getNextId: () => 'new' }) }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/image/webFontFaceCss', () => ({ buildWebFontFaceCss: () => '' }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (node: Element, key: string) => Number(node.getAttribute('data-' + key)),
  getLayerDpmm: () => 20,
  writeDataLayer: (node: Element, key: string, value: number) => node.setAttribute('data-' + key, String(value)),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (name: string, { parentCmd }: { parentCmd: BatchCommand }) => {
    const group = document.createElementNS(NS.SVG, 'g');

    group.setAttribute('aria-label', name);
    document.querySelector('#svgcontent')!.append(group);
    parentCmd.addSubCommand(new InsertElementCommand(group));

    return { layer: group };
  },
  getObjectLayer: (node: Element) => ({ elem: node.closest('.layer'), title: 'Original' }),
}));

function readSource() {
  return new Promise<string>((resolve) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(mockSource);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  document.body.innerHTML = `<svg id="svgcontent"><defs>
      <symbol id="logo"><path d="M0 0H40L20 20Z" fill="red"/></symbol>
      <symbol id="extra"><path d="M0 0H5L5 5Z"/></symbol>
    </defs><g class="layer" data-module="4"><use href="#logo" transform="rotate(90 95 105)"/><rect/></g></svg>`;
  layer = document.querySelector('.layer')!;
  mockSelected = document.querySelector('use')!;
  URL.createObjectURL = jest.fn((blob: Blob) => {
    mockSource = blob;

    return 'blob:stamp';
  });
});

it('resolves the selected SVG reference without touching the document or serializing unrelated art', async () => {
  const before = document.body.innerHTML;
  const { image, src } = await prepareStamp(mockSelected);
  const markup = await readSource();

  expect(markup).toContain('id="logo"');
  expect(markup).not.toContain('id="extra"');
  expect(markup).not.toContain('rotate(');
  expect(src).toBe('blob:stamp');
  expect(image.isConnected).toBe(false);
  expect(document.body.innerHTML).toBe(before);
  expect(mockHistory).not.toHaveBeenCalled();
});

it('uses the linked original when an imported SVG displays a low-resolution proxy', async () => {
  const symbol = document.querySelector('#logo')!;

  symbol.setAttribute('data-image-symbol', 'preview');
  symbol.insertAdjacentHTML('afterend', '<symbol id="preview" data-origin-symbol="logo"><image/></symbol>');
  mockSelected.setAttribute('href', '#preview');
  await prepareStamp(mockSelected);

  const markup = await readSource();

  expect(markup).toContain('id="logo"');
  expect(markup).not.toContain('<image');
  expect(mockSelected.getAttribute('href')).toBe('#preview');
});

it('groups the converted stamp and transformed zero-power cut path in a single reversible edit', async () => {
  const before = document.body.innerHTML;
  const { image, selection } = await prepareStamp(mockSelected);
  const attrs = { height: 30, width: 50, x: -5, y: -5 };

  commitStamp(image, 'data:image/png;base64,stamp', attrs, true, selection);
  expect(mockHistory).toHaveBeenCalledTimes(1);
  expect(mockSelect).toHaveBeenCalledWith([image]);
  expect(layer.firstElementChild).toBe(image);
  expect(image.getAttribute('transform')).toBe('rotate(90 95 105)');

  const cut = document.querySelector('#svgcontent > g:last-child path')!;

  expect(cut.getAttribute('d')).toBe('M205 5L205 55L175 55L175 5Z');
  expect(cut.getAttribute('fill')).toBe('none');
  expect(cut.parentElement!.getAttribute('data-power')).toBe('0');
  expect(cut.parentElement!.getAttribute('data-module')).toBe('4');

  const after = document.body.innerHTML;
  const batch = mockHistory.mock.calls[0][0] as BatchCommand;

  batch.unapply();
  expect(document.body.innerHTML).toBe(before);
  batch.apply();
  expect(document.body.innerHTML).toBe(after);
});

it('rejects print layers and stale previews without writes', async () => {
  const { image, selection } = await prepareStamp(mockSelected);

  layer.setAttribute('data-module', '5');
  expect(canMakeStamp(mockSelected)).toBe(false);
  layer.setAttribute('data-module', '15');
  expect(canMakeStamp(mockSelected)).toBe(true);
  expect(() => commitStamp(image, 'stamp', {}, true, { ...selection, revision: 2 })).toThrow();
  expect(mockSelected.isConnected).toBe(true);
  expect(mockHistory).not.toHaveBeenCalled();
});

it('keeps grouped 3D projections out of Stamp Maker', () => {
  layer.insertAdjacentHTML('beforeend', '<g><g><rect data-stl-photo="1"/></g></g>');
  expect(canMakeStamp(layer.lastElementChild as SVGElement)).toBe(false);
});

it('does not replace an object locked while Stamp Maker was open', async () => {
  const { image, selection } = await prepareStamp(mockSelected);

  mockSelected.setAttribute('data-lock', 'true');
  expect(() => commitStamp(image, 'stamp', {}, false, selection)).toThrow('Stamp selection changed');
  expect(mockSelected.isConnected).toBe(true);
  expect(mockHistory).not.toHaveBeenCalled();
});

it('includes local SVG paints linked through another gradient in the detached artwork', async () => {
  document
    .querySelector('defs')!
    .insertAdjacentHTML(
      'beforeend',
      '<linearGradient id="base"><stop stop-color="black"/></linearGradient><linearGradient id="ink" href="#base"/>',
    );
  document.querySelector('#logo path')!.setAttribute('fill', 'url(#ink)');
  await prepareStamp(mockSelected);

  const markup = await readSource();

  expect(markup).toContain('id="ink"');
  expect(markup).toContain('id="base"');
  expect(markup).toContain('stop-color="black"');
  expect(markup).not.toContain('id="extra"');
});
