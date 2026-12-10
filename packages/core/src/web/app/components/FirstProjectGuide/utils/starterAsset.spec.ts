import { webcrypto } from 'node:crypto';

import { isValidStarterSvg, readBundledAsset, sha256Hex } from './starterAsset';

const svgOf = (body: string, rootAttrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" ${rootAttrs}>${body}</svg>`;
const layer = (name: string, content = '<path d="M0 0L10 10"/>', attrs = '') =>
  `<g class="layer" ${attrs}><title>${name}</title>${content}</g>`;

describe('isValidStarterSvg', () => {
  test('accepts exactly the expected visible layers drawn with plain shapes', () => {
    expect(isValidStarterSvg(svgOf(layer('Engraving')), ['Engraving'])).toBe(true);
  });

  test('rejects a different number or name of layers', () => {
    expect(isValidStarterSvg(svgOf(layer('Engraving') + layer('Cutting')), ['Engraving'])).toBe(false);
    expect(isValidStarterSvg(svgOf(layer('Cutting')), ['Engraving'])).toBe(false);
    expect(isValidStarterSvg(svgOf(''), ['Engraving'])).toBe(false);
  });

  test('rejects hidden, empty and print layers', () => {
    expect(isValidStarterSvg(svgOf(layer('Engraving', undefined, 'display="none"')), ['Engraving'])).toBe(false);
    expect(isValidStarterSvg(svgOf(layer('Engraving', '')), ['Engraving'])).toBe(false);
    expect(isValidStarterSvg(svgOf(layer('Engraving', undefined, 'data-module="5"')), ['Engraving'])).toBe(false);
  });

  test('rejects images, text, references and a rotary document', () => {
    ['<image href="a.png"/>', '<text>Hi</text>', '<use href="#a"/>'].forEach((content) => {
      expect(isValidStarterSvg(svgOf(layer('Engraving', `<path d="M0 0"/>${content}`)), ['Engraving'])).toBe(false);
    });
    expect(isValidStarterSvg(svgOf(layer('Engraving'), 'data-rotary_mode="true"'), ['Engraving'])).toBe(false);
  });

  test('rejects what is not an SVG document', () => {
    expect(isValidStarterSvg('<html><body/></html>', ['Engraving'])).toBe(false);
    expect(isValidStarterSvg('<svg><g', ['Engraving'])).toBe(false);
  });
});

describe('sha256Hex', () => {
  const originalSubtle = window.crypto.subtle;

  beforeAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: webcrypto.subtle });
  });

  afterAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: originalSubtle });
  });

  test('hashes the bytes as lower-case hex', async () => {
    const bytes = new TextEncoder().encode('abc');

    expect(await sha256Hex(bytes.buffer as ArrayBuffer)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('readBundledAsset', () => {
  const OriginalXHR = window.XMLHttpRequest;
  let request: {
    abort: jest.Mock;
    onabort?: () => void;
    onerror?: () => void;
    onload?: () => void;
    open: jest.Mock;
    response: ArrayBuffer;
    responseType: string;
    send: jest.Mock;
    status: number;
  };

  beforeEach(() => {
    request = {
      abort: jest.fn(() => request.onabort?.()),
      open: jest.fn(),
      response: new ArrayBuffer(4),
      responseType: '',
      send: jest.fn(),
      status: 200,
    };
    window.XMLHttpRequest = jest.fn(() => request) as unknown as typeof XMLHttpRequest;
  });

  afterEach(() => {
    window.XMLHttpRequest = OriginalXHR;
  });

  test('resolves with the bytes, also for file:// (status 0)', async () => {
    const promise = readBundledAsset('starters/fake.bvg', new AbortController().signal);

    expect(request.open).toHaveBeenCalledWith('GET', 'starters/fake.bvg', true);
    expect(request.responseType).toBe('arraybuffer');
    request.status = 0;
    request.onload!();
    await expect(promise).resolves.toBe(request.response);
  });

  test('rejects on an HTTP error', async () => {
    const promise = readBundledAsset('starters/fake.bvg', new AbortController().signal);

    request.status = 404;
    request.onload!();
    await expect(promise).rejects.toThrow('404');
  });

  test('aborts the request when canceled', async () => {
    const controller = new AbortController();
    const promise = readBundledAsset('starters/fake.bvg', controller.signal);

    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(request.abort).toHaveBeenCalled();
  });
});
