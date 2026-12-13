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
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';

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
