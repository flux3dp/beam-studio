jest.unmock('@core/app/constants/presets');

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({ toggleAutoSave: jest.fn() }));

const mockChangeWorkarea = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/changeWorkarea',
  () =>
    (...args: unknown[]) =>
      mockChangeWorkarea(...args),
);

const mockImportBvgString = jest.fn();

jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({
  importBvgString: (...args: unknown[]) => mockImportBvgString(...args),
}));

const mockReadBeam = jest.fn();

jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: (...args: unknown[]) => mockReadBeam(...args) }));

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  toggleUnsavedChangedDialog: () => mockToggleUnsavedChangedDialog(),
}));
jest.mock('@core/helpers/hashHelper', () => ({ checkIsAtEditor: () => true }));

const mockLoadExampleFile = jest.fn();

jest.mock('@core/helpers/menubar/exampleFiles', () => ({
  loadExampleFile: (...args: unknown[]) => mockLoadExampleFile(...args),
}));

const mockResolveLaunchRequest = jest.fn();

jest.mock('./catalog', () => ({ resolveLaunchRequest: (...args: unknown[]) => mockResolveLaunchRequest(...args) }));

const mockLoadAssembly = jest.fn();

jest.mock('./loadAssembly', () => ({ loadAssembly: () => mockLoadAssembly() }));

const mockGunzip = jest.fn();
const mockReadBundledAsset = jest.fn();
const mockSha256Hex = jest.fn();

jest.mock('./assets', () => ({
  gunzip: (...args: unknown[]) => mockGunzip(...args),
  isGzip: jest.requireActual('./assets').isGzip,
  readBundledAsset: (...args: unknown[]) => mockReadBundledAsset(...args),
  sha256Hex: (...args: unknown[]) => mockSha256Hex(...args),
}));

import alertConstants from '@core/app/constants/alert-constants';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import presets from '@core/app/constants/presets';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { fhx2rfWatts } from '@core/helpers/device/deviceStore';
import storage from '@core/implementations/storage';
import type { IAlert } from '@core/interfaces/IAlert';

import { openTemplateInCurrentTab } from './openTemplate';
import type { AuthoredTemplate, CatalogEntry, TemplateLaunchRequest } from './types';

const item = {
  heightMm: 40,
  id: 'gift-tag',
  revision: 1,
  titleKey: 'gift_tag',
  variants: [],
  widthMm: 70,
} as unknown as AuthoredTemplate;
const variant = {
  checksum: 'c0ffee',
  id: 'beambox-2',
  layers: [],
  scene: 'assets/project-templates/gift-tag-beambox-2.bvg',
  status: 'approved' as const,
  workarea: 'fbb2' as const,
};
const templateEntry: CatalogEntry = {
  item,
  key: 'template:gift-tag:beambox-2',
  kind: 'template',
  variant,
  workarea: 'fbb2',
};
const templateRequest: TemplateLaunchRequest = {
  id: 'gift-tag',
  kind: 'template',
  revision: 1,
  variantId: 'beambox-2',
};

describe('openTemplateInCurrentTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ workarea: 'fbm1' });
    mockToggleUnsavedChangedDialog.mockResolvedValue(true);
    mockImportBvgString.mockResolvedValue(true);
    mockReadBeam.mockResolvedValue(true);
    mockLoadAssembly.mockResolvedValue(jest.requireActual('./assembly'));
    mockReadBundledAsset.mockResolvedValue(new TextEncoder().encode('<svg></svg>').buffer);
    mockSha256Hex.mockResolvedValue('c0ffee');
    currentFileManager.setLocalFile('/Users/me/Documents/order.beam');
  });

  describe('HEXA RF', () => {
    const layer = (name: string, preset: string) =>
      `<g class="layer" data-strength="99" data-speed="99" data-configName="${preset}"><title>${name}</title></g>`;
    const scene = (layers: string) =>
      new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" data-workarea="fbb2">${layers}</svg>`).buffer;
    const imported = () => new DOMParser().parseFromString(mockImportBvgString.mock.calls[0][0], 'image/svg+xml');
    const pick =
      (label: string) =>
      ({ buttons }: IAlert) =>
        buttons!.find((b) => b.label === label)!.onClick!();

    beforeEach(() => {
      mockResolveLaunchRequest.mockReturnValue({
        ...templateEntry,
        variant: { ...variant, id: 'hexa-rf', workarea: 'fhx2rf' },
        workarea: 'fhx2rf',
      });
      mockReadBundledAsset.mockResolvedValue(
        scene(layer('Cut', 'wood_3mm_cutting') + layer('Engrave@@second', 'acrylic_engraving')),
      );
      useGlobalPreferenceStore.setState({ model: 'fhx2rf' });
      useCanvasStore.setState({ watt: 30 });
      storage.set('selected-device', 'rf');
      storage.set('device-store', {});
    });

    afterEach(() => {
      storage.removeAt('selected-device');
      storage.removeAt('device-store');
    });

    test.each(fhx2rfWatts)('applies the chosen %i W to both sheets without changing defaults', async (watt) => {
      mockPopUp.mockImplementationOnce(pick(`${watt} W`));
      await openTemplateInCurrentTab(templateRequest);

      expect(mockChangeWorkarea).toHaveBeenCalledWith('fhx2rf');
      expect(useCanvasStore.getState().watt).toBe(watt);
      expect(useCanvasStore.getState().rfTemplateDevice?.uuid).toBe('rf');
      expect(storage.get('device-store')).toEqual({});

      const doc = imported();

      expect(doc.documentElement.getAttribute('data-workarea')).toBe('fhx2rf');
      expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 7400 4100');
      expect(doc.querySelectorAll('g.layer')).toHaveLength(2);
      doc.querySelectorAll('g.layer').forEach((group) => {
        const key = group.getAttribute('data-configName')!;
        const preset = presets[key][`fhx2rf_${watt}`]![LayerModule.LASER_UNIVERSAL]!;

        expect(group.getAttribute('data-strength')).toBe(String(preset.power));
        expect(group.getAttribute('data-speed')).toBe(String(preset.speed));
      });
    });

    test('skips the question only for a configured default RF machine', async () => {
      storage.set('device-store', { rf: { model: 'fhx2rf', watt: 80 } });
      await openTemplateInCurrentTab(templateRequest);

      expect(mockPopUp).not.toHaveBeenCalled();
      expect(useCanvasStore.getState().watt).toBe(80);
    });

    test.each([
      ['fbb2', 'rf', 80],
      ['fhx2rf', 'other', 60],
      ['fhx2rf', 'rf', 999],
      ['fhx2rf', 'rf', undefined],
    ] as const)('asks with default %s and %s at %s W, and respects Cancel', async (model, uuid, watt) => {
      useGlobalPreferenceStore.setState({ model });

      const devices = storage.get('device-store');

      // Simulate stale or malformed persisted preferences.
      Object.assign(devices, { [uuid]: { model: 'fhx2rf', watt } });
      storage.set('device-store', devices);
      mockPopUp.mockImplementationOnce(pick('Cancel'));
      await openTemplateInCurrentTab(templateRequest);

      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockImportBvgString).not.toHaveBeenCalled();
      expect(mockChangeWorkarea).not.toHaveBeenCalled();
      expect(useCanvasStore.getState().watt).toBe(30);
    });

    test('unmatched layers require confirmation and open at zero power without Beambox II parameters', async () => {
      mockReadBundledAsset.mockResolvedValue(scene(layer('Score', '') + layer('Cut', 'unknown_cutting')));
      mockPopUp.mockImplementationOnce(pick('60 W')).mockImplementationOnce(({ buttons }: IAlert) => {
        buttons!.find((b) => !b.isDismiss)!.onClick!();
      });
      await openTemplateInCurrentTab(templateRequest);

      expect(mockPopUp.mock.calls[1][0].message).toMatch(/score.*cut.*0% power/i);

      const doc = imported();

      expect(doc.querySelector('[data-template-score="1"]')).toBeTruthy();
      expect(doc.querySelectorAll('[data-strength="0"]')).toHaveLength(2);
      expect(doc.querySelector('[data-speed], [data-configName]')).toBeNull();
    });

    test('cancelling an unmatched layer or failing to import keeps the previous wattage', async () => {
      mockReadBundledAsset.mockResolvedValueOnce(scene(layer('Cut', '')));
      mockPopUp.mockImplementationOnce(pick('60 W')).mockImplementationOnce(pick('Cancel'));
      await openTemplateInCurrentTab(templateRequest);

      expect(mockImportBvgString).not.toHaveBeenCalled();
      expect(mockChangeWorkarea).not.toHaveBeenCalled();
      expect(useCanvasStore.getState().watt).toBe(30);

      mockPopUp.mockImplementationOnce(pick('60 W'));
      mockImportBvgString.mockResolvedValueOnce(false);
      await openTemplateInCurrentTab(templateRequest);
      expect(mockImportBvgString).toHaveBeenCalledTimes(1);
      expect(useCanvasStore.getState().watt).toBe(30);
    });
  });

  test('asks again when the receiving document is edited during a download', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);
    mockToggleUnsavedChangedDialog.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    currentFileManager.setHasUnsavedChanges(true);
    mockReadBundledAsset.mockImplementationOnce(async () => {
      currentFileManager.setHasUnsavedChanges(true);

      return new TextEncoder().encode('<svg/>').buffer;
    });
    await openTemplateInCurrentTab(templateRequest);
    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(2);
    expect(mockImportBvgString).not.toHaveBeenCalled();
    expect(mockChangeWorkarea).not.toHaveBeenCalled();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
  });

  test.each(['beam', 'bvg'])('keeps the original identity and work area on a rejected %s', async (ext) => {
    const unapply = jest.fn();

    mockChangeWorkarea.mockReturnValueOnce({ unapply });
    mockResolveLaunchRequest.mockReturnValue({ ...templateEntry, variant: { ...variant, scene: 'example.' + ext } });
    mockImportBvgString.mockResolvedValue(false);
    mockReadBeam.mockResolvedValue(false);
    await openTemplateInCurrentTab(templateRequest);
    expect(unapply).toHaveBeenCalledTimes(1);
    expect(currentFileManager.getPath()).toBe('/Users/me/Documents/order.beam');
  });

  test('keeps Score Only when optional assembly data fails to load', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);
    mockLoadAssembly.mockRejectedValueOnce(new Error('offline'));
    mockReadBundledAsset.mockResolvedValueOnce(
      new TextEncoder().encode('<svg><g class="layer"><title>Score</title></g></svg>').buffer,
    );
    await openTemplateInCurrentTab(templateRequest);
    expect(mockImportBvgString).toHaveBeenCalledWith(expect.stringContaining('data-template-score="1"'));
  });

  test('an unknown or retired request fails closed with a message', async () => {
    mockResolveLaunchRequest.mockReturnValue(null);

    await openTemplateInCurrentTab(null);

    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Couldn't open this project.", type: alertConstants.SHOW_POPUP_ERROR }),
    );
    expect(mockLoadExampleFile).not.toHaveBeenCalled();
    expect(mockReadBundledAsset).not.toHaveBeenCalled();
  });

  test('a machine example opens through the example loader, in the model it was picked for', async () => {
    const request: TemplateLaunchRequest = {
      exampleKey: 'IMPORT_EXAMPLE_BEAMBOX_2',
      kind: 'machine-example',
      workarea: 'fbb2',
    };

    mockResolveLaunchRequest.mockReturnValue({ ...request, key: 'example', kind: 'machine-example' });

    await openTemplateInCurrentTab(request);

    expect(mockResolveLaunchRequest).toHaveBeenCalledWith(request);
    expect(mockLoadExampleFile).toHaveBeenCalledWith('IMPORT_EXAMPLE_BEAMBOX_2', { workarea: 'fbb2' });
  });

  test('an authored template opens as a fresh, named copy in its own work area', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);

    await openTemplateInCurrentTab(templateRequest);

    expect(mockReadBundledAsset).toHaveBeenCalledWith('assets/project-templates/gift-tag-beambox-2.bvg');
    expect(mockChangeWorkarea).toHaveBeenCalledWith('fbb2');
    expect(mockImportBvgString).toHaveBeenCalledWith('<svg></svg>');
    expect(mockChangeWorkarea.mock.invocationCallOrder[0]).toBeLessThan(
      mockImportBvgString.mock.invocationCallOrder[0],
    );
    expect(currentFileManager.getName()).toBe('gift_tag');
    expect(currentFileManager.getPath()).toBeNull();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
  });

  test('enables Score Only when opening a template with no assembly', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);

    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g class="layer"><title>Score</title></g></svg>';

    mockReadBundledAsset.mockResolvedValue(new TextEncoder().encode(svg).buffer);
    await openTemplateInCurrentTab(templateRequest);

    expect(mockImportBvgString).toHaveBeenCalledWith(expect.stringContaining('data-template-score="1"'));
  });

  test('bytes that are not the signed-off ones are not opened', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);
    mockSha256Hex.mockResolvedValue('beef');

    await openTemplateInCurrentTab(templateRequest);

    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ message: "Couldn't open this project." }));
    expect(mockImportBvgString).not.toHaveBeenCalled();
    expect(mockChangeWorkarea).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/Users/me/Documents/order.beam');
  });

  test('a read failure offers Retry and leaves the document alone', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);
    mockReadBundledAsset.mockRejectedValueOnce(new Error('offline'));

    await openTemplateInCurrentTab(templateRequest);

    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ buttonType: alertConstants.RETRY_CANCEL }));
    expect(mockImportBvgString).not.toHaveBeenCalled();

    await mockPopUp.mock.calls[0][0].onRetry();

    expect(mockImportBvgString).toHaveBeenCalledTimes(1);
    // retry does not ask about unsaved changes again
    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
  });

  describe('a gzipped scene', () => {
    const gzEntry: CatalogEntry = {
      ...templateEntry,
      variant: { ...variant, scene: 'assets/project-templates/gift-tag/beambox-ii.bvg.gz', status: 'unverified' },
    } as CatalogEntry;
    const shipped = new Uint8Array([0x1f, 0x8b, 8]).buffer;

    test('is inflated, then checked and imported', async () => {
      const inflated = new TextEncoder().encode('<svg id="sheets"></svg>').buffer;

      mockResolveLaunchRequest.mockReturnValue(gzEntry);
      mockReadBundledAsset.mockResolvedValue(shipped);
      mockGunzip.mockResolvedValue(inflated);

      await openTemplateInCurrentTab(templateRequest);

      expect(mockGunzip).toHaveBeenCalledWith(shipped);
      expect(mockSha256Hex).toHaveBeenCalledWith(inflated);
      expect(mockImportBvgString).toHaveBeenCalledWith('<svg id="sheets"></svg>');
      expect(mockChangeWorkarea).toHaveBeenCalledWith('fbb2');
    });

    test('a scene the server already inflated opens as it is', async () => {
      mockResolveLaunchRequest.mockReturnValue(gzEntry);

      await openTemplateInCurrentTab(templateRequest);

      expect(mockGunzip).not.toHaveBeenCalled();
      expect(mockImportBvgString).toHaveBeenCalledWith('<svg></svg>');
    });

    test('a scene that does not inflate is not opened', async () => {
      mockResolveLaunchRequest.mockReturnValue(gzEntry);
      mockReadBundledAsset.mockResolvedValue(shipped);
      mockGunzip.mockRejectedValue(new Error('incorrect header check'));

      await openTemplateInCurrentTab(templateRequest);

      expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ message: "Couldn't open this project." }));
      expect(mockChangeWorkarea).not.toHaveBeenCalled();
      expect(mockImportBvgString).not.toHaveBeenCalled();
      expect(currentFileManager.getPath()).toBe('/Users/me/Documents/order.beam');
    });

    test('a scene whose content changed is not opened', async () => {
      mockResolveLaunchRequest.mockReturnValue(gzEntry);
      mockReadBundledAsset.mockResolvedValue(shipped);
      mockGunzip.mockResolvedValue(new TextEncoder().encode('<svg id="other"></svg>').buffer);
      mockSha256Hex.mockResolvedValue('beef');

      await openTemplateInCurrentTab(templateRequest);

      expect(mockImportBvgString).not.toHaveBeenCalled();
      expect(mockChangeWorkarea).not.toHaveBeenCalled();
    });
  });

  test('cancelling the unsaved-changes question keeps the current document', async () => {
    mockResolveLaunchRequest.mockReturnValue(templateEntry);
    mockToggleUnsavedChangedDialog.mockResolvedValue(false);

    await openTemplateInCurrentTab(templateRequest);

    expect(mockReadBundledAsset).not.toHaveBeenCalled();
    expect(mockChangeWorkarea).not.toHaveBeenCalled();
  });
});
