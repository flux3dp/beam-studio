import { webcrypto } from 'node:crypto';

import type { StarterPack } from '../types';

const mockGetAllLayers = jest.fn();
const mockGetDocumentState = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => mockGetAllLayers(),
}));

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: { getState: () => mockGetDocumentState() },
}));

// the layer's settings straight from its attributes (power is data-strength, passes data-repeat)
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => {
    const attribute = { passes: 'repeat', power: 'strength' }[key] ?? key;
    const value = layer.getAttribute(`data-${attribute}`);

    if (value === null) return undefined;

    return key === 'dpi' ? value : Number(value);
  },
}));

import { compareStarterScene, readStarterScene, verifyStarterScene } from './scene';

// a 1 × 1 PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const NS_XLINK = 'http://www.w3.org/1999/xlink';

const pack = {
  artwork: {
    kind: 'bm2-example-raster',
    picture: { height: 1, path: 'p.png', sha256: '', width: 1 },
    sizeUnits: 492.25606,
    source: { path: 's.bvg', sha256: 's' },
  },
  layers: ['engraving'],
  model: 'fbm2',
  recipe: { airAssist: 100, dpi: 'medium', module: 15, passes: 1, power: 10, shading: true, speed: 300 },
} as unknown as StarterPack;

let group: SVGGElement;
let image: SVGImageElement;

const build = () => {
  group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.innerHTML = '<title>engraving</title><filter id="filter#333333"><feColorMatrix/></filter>';
  Object.entries({ dpi: 'medium', module: '15', repeat: '1', speed: '300', strength: '10' }).forEach(([key, value]) =>
    group.setAttribute(`data-${key}`, value),
  );
  image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  image.setAttributeNS(NS_XLINK, 'xlink:href', `data:image/png;base64,${PNG}`);
  Object.entries({ 'data-shading': 'true', height: '492.25606', width: '492.25606', x: '557.74', y: '300' }).forEach(
    ([key, value]) => image.setAttribute(key, value),
  );
  group.appendChild(image);
  mockGetAllLayers.mockReturnValue([{ getGroup: () => group, getName: () => 'engraving', isVisible: () => true }]);
};

describe('the imported starter scene', () => {
  const originalSubtle = window.crypto.subtle;

  beforeAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: webcrypto.subtle });
  });

  afterAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: originalSubtle });
  });

  beforeEach(async () => {
    build();
    mockGetDocumentState.mockReturnValue({ rotary_mode: false, workarea: 'fbm2' });
    // the fixture's real digest
    pack.artwork!.picture.sha256 = Buffer.from(
      await webcrypto.subtle.digest('SHA-256', Buffer.from(PNG, 'base64')),
    ).toString('hex');
  });

  test('verifies the canvas against the pack and keeps its position and signature', async () => {
    const scene = await verifyStarterScene(pack);

    expect(scene).toMatchObject({ position: { x: 557.74, y: 300 }, signature: expect.any(String) });
    expect(compareStarterScene(pack, scene!)).toBe('same');
  });

  test.each([
    ['another work area', () => mockGetDocumentState.mockReturnValue({ workarea: 'fbm1' })],
    ['rotary', () => mockGetDocumentState.mockReturnValue({ rotary_mode: true, workarea: 'fbm2' })],
    ['another power', () => group.setAttribute('data-strength', '30')],
    ['a rotated image', () => image.setAttribute('transform', 'rotate(10)')],
    ['a resized image', () => image.setAttribute('width', '300')],
    [
      'other pixels',
      () => image.setAttributeNS(NS_XLINK, 'xlink:href', `data:image/png;base64,${PNG.slice(0, -8)}AAAAAAA=`),
    ],
    ['a second object', () => group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'rect'))],
    [
      'a hidden layer',
      () =>
        mockGetAllLayers.mockReturnValue([
          { getGroup: () => group, getName: () => 'engraving', isVisible: () => false },
        ]),
    ],
  ])('refuses %s', async (_name, change) => {
    change();
    await expect(verifyStarterScene(pack)).resolves.toBeNull();
  });

  test('a move is only a new position; any change to the job is the job', async () => {
    const scene = (await verifyStarterScene(pack))!;

    image.setAttribute('x', '600');
    expect(compareStarterScene(pack, scene)).toBe('position');

    group.setAttribute('data-speed', '100');
    expect(compareStarterScene(pack, scene)).toBe('job');

    group.setAttribute('data-speed', '300');
    mockGetDocumentState.mockReturnValue({ 'pass-through': true, rotary_mode: false, workarea: 'fbm2' });
    expect(compareStarterScene(pack, scene)).toBe('job');

    mockGetAllLayers.mockReturnValue([]);
    expect(readStarterScene(pack)).toBeNull();
    expect(compareStarterScene(pack, scene)).toBe('job');
  });
});
