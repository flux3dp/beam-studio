const mockCreateWorker = jest.fn();
const mockWaitForImageUrl = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({ zoomRatio: 1 }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (svg: unknown) => void) =>
    callback({
      Canvas: { undoMgr: { beginUndoableChange: jest.fn(), finishUndoableChange: () => ({}) } },
      Edit: { browser: { isSafari: () => false }, utilities: { setHref: jest.fn() } },
    }),
}));
jest.mock('./createImageSymbolWorker', () => ({ createImageSymbolWorker: () => mockCreateWorker() }));
jest.mock('./getMaxStrokeWidth', () => () => 1);
jest.mock('./updateImageSymbol', () => ({
  __esModule: true,
  default: jest.fn(),
  waitForImageSymbolUrl: (preview: SVGSymbolElement) => mockWaitForImageUrl(preview),
}));

import { BatchCommand } from '@core/app/svgedit/history/history';

import symbolMaker from './symbolMaker';
import updateImageSymbol from './updateImageSymbol';

const source = (id: string) => {
  const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');

  symbol.id = id;
  symbol.setAttribute('data-bbox', '{"width":10,"height":20,"x":0,"y":0}');
  document.querySelector('#svg_defs defs')!.appendChild(symbol);

  return symbol;
};

const largeSource = (id: string) => {
  const symbol = source(id);

  symbol.textContent = 'x'.repeat(65536);

  return symbol;
};

const worker = () => ({
  onerror: jest.fn(),
  onmessage: jest.fn(),
  postMessage: jest.fn(),
  terminate: jest.fn(),
});

describe('makeImageSymbol', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '<svg id="svgcanvas"><svg id="svg_defs"><defs/></svg></svg>';
  });

  afterEach(() => jest.restoreAllMocks());

  it('skips layout on vector uses without an image cache when returning them to their layer', async () => {
    source('vector');

    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');

    use.setAttribute('href', '#vector');
    use.getBBox = jest.fn();
    document.querySelector('#svgcanvas')!.appendChild(use);
    await symbolMaker.reRenderImageSymbol(use);
    expect(use.getBBox).not.toHaveBeenCalled();
    expect(mockCreateWorker).not.toHaveBeenCalled();
  });

  it('does not replace a new drawing’s preview when a worker finishes for a detached source with the same ID', async () => {
    const pending = worker();

    mockCreateWorker.mockReturnValueOnce(pending);

    const promise = symbolMaker.makeImageSymbol(largeSource('part'));

    document.querySelector('#svg_defs')!.innerHTML = '<defs><symbol id="part"/><symbol id="part_image"/></defs>';

    const replacement = document.getElementById('part_image');

    pending.onmessage({ data: new Blob() });
    expect(await promise).toBeNull();
    expect(pending.terminate).toHaveBeenCalledTimes(1);
    expect(document.getElementById('part_image')).toBe(replacement);
    expect(updateImageSymbol).not.toHaveBeenCalled();
  });

  it('retains the vector and releases a failed preview worker', async () => {
    const pending = worker();

    mockCreateWorker.mockReturnValueOnce(pending);
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const promise = symbolMaker.makeImageSymbol(largeSource('part'));

    pending.onerror(new ErrorEvent('error'));
    expect(await promise).toBeNull();
    expect(pending.terminate).toHaveBeenCalledTimes(1);
    expect(document.getElementById('part_image')).toBeNull();
    expect(document.getElementById('part')).not.toBeNull();
  });

  it('records simultaneous previews when inserted so redo never references a missing sibling', async () => {
    const parentCmd = new BatchCommand('Import');

    const previews = Promise.all([
      symbolMaker.makeImageSymbol(source('a'), { parentCmd }),
      symbolMaker.makeImageSymbol(source('b'), { parentCmd }),
    ]);

    const [a, b] = await previews;

    expect(mockCreateWorker).not.toHaveBeenCalled();
    expect(updateImageSymbol).toHaveBeenCalledWith(
      expect.objectContaining({ svgBlob: expect.objectContaining({ type: 'image/svg+xml' }) }),
    );

    expect(a?.isConnected).toBe(true);
    expect(b?.isConnected).toBe(true);
    parentCmd.unapply();
    expect(document.getElementById('a_image')).toBeNull();
    expect(document.getElementById('b_image')).toBeNull();
    parentCmd.apply();
    expect(document.getElementById('a_image')).toBe(a);
    expect(document.getElementById('b_image')).toBe(b);
  });
});

it.each(['href', 'xlink:href'])(
  'resolves literal vector preview ids for %s without creating a competing link',
  (attr) => {
    document.body.innerHTML = `<svg xmlns:xlink="http://www.w3.org/1999/xlink">
    <symbol id="123.a" data-image-symbol="123.a_image" />
    <symbol id="123.a_image" data-origin-symbol="123.a" />
    <use ${attr}="#123.a_image"/>
  </svg>`;

    const use = document.querySelector('use')!;

    symbolMaker.switchImageSymbol(use, false);
    expect(use.getAttribute(attr)).toEqual('#123.a');
    expect(use.attributes.length).toBe(1);
    symbolMaker.switchImageSymbol(use, true);
    expect(use.getAttribute(attr)).toEqual('#123.a_image');
    document.body.innerHTML = '';
  },
);
