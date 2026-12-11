import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

/**
 * The product owner's run on a real beamo II (2026-12-11): on Place the image he took a Camera
 * Preview photo, the guide went away, and when he came back it refused to go on because the canvas
 * "already had an imported file", his own example. This walks his sequence through the real store
 * and the real canvas checks (`utils/scene`, `utils/document`) on a simulated canvas: only the
 * editor's own modules and the loader's file I/O are stand-ins.
 */

const NS_SVG = 'http://www.w3.org/2000/svg';
const NS_XLINK = 'http://www.w3.org/1999/xlink';

interface FakeLayer {
  getGroup: () => SVGGElement;
  getName: () => string;
  isVisible: () => boolean;
}

const canvas: { document: Record<string, unknown>; isFresh: boolean; layers: FakeLayer[] } = {
  document: { rotary_mode: false, workarea: 'fbm2' },
  isFresh: true,
  layers: [],
};
const file = { isCloudFile: false, name: null as null | string, path: null as null | string };

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: () => canvas.layers.map((layer) => layer.getName()),
  getAllLayers: () => canvas.layers,
}));
jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: { getState: () => canvas.document },
}));
jest.mock('@core/app/svgedit/freshDocumentStore', () => ({ isFreshDocument: () => canvas.isFresh }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getHasUnsavedChanges: () => false,
  getName: () => file.name,
  getPath: () => file.path,
  get isCloudFile() {
    return file.isCloudFile;
  },
}));
// the layer's settings straight from its attributes (power is data-strength)
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => {
    const value = layer.getAttribute(`data-${key === 'power' ? 'strength' : key}`);

    if (value === null) return undefined;

    return key === 'dpi' ? value : Number(value);
  },
}));

const mockLoadStarter = jest.fn();

jest.mock('./utils/loadStarter', () => ({ loadStarter: (...args: any[]) => mockLoadStarter(...args) }));
jest.mock('./manifest', () => {
  const actual = jest.requireActual('./manifest');
  const approved = { ...actual.BM2_SPACE_BADGE, approvedReview: 'fixture-review-for-tests' };

  return { ...actual, BM2_SPACE_BADGE: approved, READING_EXAMPLE_PACK: approved, STARTER_PACKS: [approved] };
});

import { BM2_SPACE_BADGE } from './manifest';
import { useFirstProjectGuideStore } from './store';
import { verifyStarterScene } from './utils/scene';

const store = () => useFirstProjectGuideStore.getState();
const machine = { model: 'fbm2' as const, name: 'Studio', serial: 'FAKE000009', uuid: 'fake-uuid-9' };
const picture = readFileSync(resolve(__dirname, '../../../assets', BM2_SPACE_BADGE.artwork!.picture.path));

let image: SVGImageElement;
let group: SVGGElement;

/** what the import puts on the canvas: the example's one engraving layer holding its picture */
const importExample = () => {
  group = document.createElementNS(NS_SVG, 'g') as SVGGElement;
  group.innerHTML = '<title>engraving</title><filter id="filter#333333"><feColorMatrix/></filter>';
  Object.entries({ airAssist: '100', dpi: 'medium', module: '15', repeat: '1', speed: '300', strength: '10' }).forEach(
    ([key, value]) => group.setAttribute(`data-${key}`, value),
  );
  image = document.createElementNS(NS_SVG, 'image') as SVGImageElement;
  image.setAttributeNS(NS_XLINK, 'xlink:href', `data:image/png;base64,${picture.toString('base64')}`);
  Object.entries({
    'data-shading': 'true',
    height: '492.25606',
    width: '492.25606',
    x: '557.74397',
    y: '300.00035',
  }).forEach(([key, value]) => image.setAttribute(key, value));
  group.appendChild(image);
  canvas.layers = [{ getGroup: () => group, getName: () => 'engraving', isVisible: () => true }];
  canvas.isFresh = false;
  file.name = 'beamo II in space';
};

/** let the guide's own asynchronous checks of the canvas finish */
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
};

const openMake = async () => {
  store().open(
    { intent: 'make', machine, onComplete: jest.fn() },
    { isMobile: false, isTargetLive: true, opener: null },
  );
  await flush();
};

/** a committed edit: the editor's history moved on, so the guide looks at the canvas again */
const edit = async (change: () => void) => {
  change();
  store().checkEdits();
  await flush();
};

describe('the product owner’s beamo II run', () => {
  const originalSubtle = window.crypto.subtle;

  beforeAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: webcrypto.subtle });
  });

  afterAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: originalSubtle });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    canvas.layers = [];
    canvas.isFresh = true;
    canvas.document = { rotary_mode: false, workarea: 'fbm2' };
    Object.assign(file, { isCloudFile: false, name: null, path: null });
    mockLoadStarter.mockImplementation(async () => {
      importExample();

      return { name: 'beamo II in space', scene: await verifyStarterScene(BM2_SPACE_BADGE) };
    });
  });

  test('a preview, End Preview, a moved picture, the rail away and back, and a reopened guide never break it', async () => {
    await openMake();
    store().next();
    await store().openStarter();
    expect(store().starter).toBe('loaded');
    store().next();
    store().setFocused(true);
    store().next();
    expect(store().step).toBe('place');

    // Camera Preview: the rail stays (no collapse), a new photo lands on the canvas background
    await edit(() => {
      useCameraPreviewStore.setState({ isPreviewMode: true });
      useCameraPreviewStore.setState({ previewPhotoTime: { first: Date.now() + 1000, last: Date.now() + 1000 } });
    });
    // End Preview, then the picture dragged onto the wood
    await edit(() => {
      useCameraPreviewStore.setState({ isPreviewMode: false });
      image.setAttribute('x', '1200');
      image.setAttribute('y', '640');
    });
    // the rail collapsed and resumed by hand
    store().setCollapsed(true);
    store().setCollapsed(false);
    // saved to disk under its name: still the example
    await edit(() => {
      file.path = '/Users/someone/beamo II in space.beam';
    });
    expect(store()).toMatchObject({ notice: null, starter: 'loaded', step: 'place' });

    store().confirmPlacement();
    expect(store().step).toBe('review');

    // what he did: the guide closed, then opened again from the checklist
    store().close();
    mockLoadStarter.mockClear();
    await openMake();
    expect(store()).toMatchObject({ starter: 'loaded', step: 'project' });
    store().next();
    // Open the example has nothing to import: the example on the canvas is his, Next goes on
    await store().openStarter();
    store().next();
    expect(store().step).toBe('focus');
    expect(mockLoadStarter).not.toHaveBeenCalled();
  });

  test('only a real, different edit sends him back, with the example one tap (or one Undo) away', async () => {
    await openMake();
    store().next();
    await store().openStarter();
    store().next();
    store().setFocused(true);
    store().next();

    // another object on the canvas
    const extra = document.createElementNS(NS_SVG, 'rect');

    await edit(() => group.appendChild(extra));
    expect(store()).toMatchObject({ notice: 'changed', starter: 'changed', step: 'example' });

    // Undo: the example is back as it was, and the guide sees it
    await edit(() => extra.remove());
    expect(store().starter).toBe('loaded');

    // a changed layer setting, then Put the example back
    store().next();
    store().setFocused(true);
    store().next();
    await edit(() => group.setAttribute('data-strength', '40'));
    expect(store().starter).toBe('changed');

    mockLoadStarter.mockImplementationOnce(async (_pack, { canImport }: { canImport: () => boolean }) => {
      // only over the example's own document, never another file
      expect(canImport()).toBe(true);
      importExample();

      return { name: 'beamo II in space', scene: await verifyStarterScene(BM2_SPACE_BADGE) };
    });
    await store().restoreStarter();
    expect(store()).toMatchObject({ starter: 'loaded', step: 'example' });
  });

  test('another file opened over it is not the example, and is never replaced', async () => {
    await openMake();
    store().next();
    await store().openStarter();
    store().next();
    store().setFocused(true);
    store().next();

    await edit(() => {
      file.name = 'Customer job';
      group.setAttribute('data-speed', '20');
    });
    expect(store().starter).toBe('idle');

    await store().openStarter();
    expect(store().starter).toBe('needs-new-project');
  });
});
