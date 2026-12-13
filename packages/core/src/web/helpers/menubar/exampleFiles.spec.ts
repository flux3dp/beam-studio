const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/beambox/constant', () => ({ adorModels: new Set(), nxModels: new Set() }));
jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/initState', () => ({ initState: jest.fn() }));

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
jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: jest.fn() }));

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  toggleUnsavedChangedDialog: () => mockToggleUnsavedChangedDialog(),
}));
jest.mock('@core/helpers/fileImportHelper', () => ({ setFileInAnotherTab: jest.fn() }));
jest.mock('@core/helpers/hashHelper', () => ({ checkIsAtEditor: () => true, isAtPage: () => false }));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/helpers/layer/layer-helper', () => ({ getAllLayers: () => [] }));
jest.mock('../checkFeature', () => jest.requireActual('@mocks/@core/helpers/checkFeature'));

import alertConstants from '@core/app/constants/alert-constants';
import { LaserType } from '@core/app/constants/promark-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';

import { setPromarkInfo } from '@core/helpers/device/promark/promark-info';

import { getExampleLabel, getStarterExampleKey, loadExampleFile } from './exampleFiles';

const mockSetHasUnsavedChanges = jest.spyOn(currentFileManager, 'setHasUnsavedChanges');
const mockClear = jest.spyOn(currentFileManager, 'clear');
const mockSetFileName = jest.spyOn(currentFileManager, 'setFileName');

class MockXhr {
  static instances: MockXhr[] = [];

  onerror: (() => void) | null = null;
  onload: (() => Promise<void>) | null = null;
  open = jest.fn();
  response: Blob = new Blob(['<svg></svg>']);
  responseType = '';
  send = jest.fn();
  status = 200;

  constructor() {
    MockXhr.instances.push(this);
  }
}

describe('loadExampleFile', () => {
  const originalXhr = window.XMLHttpRequest;

  beforeEach(() => {
    jest.clearAllMocks();
    MockXhr.instances = [];
    window.XMLHttpRequest = MockXhr as any;
    mockToggleUnsavedChangedDialog.mockResolvedValue(true);
    mockImportBvgString.mockResolvedValue(true);
    currentFileManager.setLocalFile('/Users/me/Documents/previous.beam');
    jest.clearAllMocks();
  });

  afterAll(() => {
    window.XMLHttpRequest = originalXhr;
  });

  it('offers a retry when the download fails, and retry downloads again without asking to save', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');

    expect(MockXhr.instances).toHaveLength(1);
    MockXhr.instances[0].onerror!();

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({
        buttonType: alertConstants.RETRY_CANCEL,
        message: "Couldn't download the example. Check your connection and try again.",
      }),
    );

    mockPopUp.mock.calls[0][0].onRetry();

    expect(MockXhr.instances).toHaveLength(2);
    expect(MockXhr.instances[1].open).toHaveBeenCalledWith('GET', expect.stringContaining('examples/badge.bvg'), true);
    expect(MockXhr.instances[1].send).toHaveBeenCalledTimes(1);
    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  it('treats an error status as a failed download', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');

    const xhr = MockXhr.instances[0];

    xhr.status = 404;
    await xhr.onload!();

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.calls[0][0].message).toBe(
      "Couldn't download the example. Check your connection and try again.",
    );
    expect(mockImportBvgString).not.toHaveBeenCalled();
    expect(mockSetHasUnsavedChanges).not.toHaveBeenCalled();
    expect(mockClear).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('previous');
    expect(currentFileManager.getPath()).toBe('/Users/me/Documents/previous.beam');
  });

  it('keeps the current file when an example download completes but its scene is rejected', async () => {
    mockImportBvgString.mockResolvedValueOnce(false);
    await loadExampleFile('IMPORT_EXAMPLE');
    await MockXhr.instances[0].onload!();

    expect(mockClear).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/Users/me/Documents/previous.beam');
  });

  it('ignores a stale download after a new clean document has opened', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');
    currentFileManager.clear();
    await MockXhr.instances[0].onload!();
    expect(mockImportBvgString).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBeNull();
  });

  it('opens the example as a new document named after its menu item', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');
    await MockXhr.instances[0].onload!();

    expect(mockClear).toHaveBeenCalledTimes(1);
    expect(mockSetFileName).toHaveBeenCalledWith('Example of beamo');
    expect(mockImportBvgString.mock.invocationCallOrder[0]).toBeLessThan(mockClear.mock.invocationCallOrder[0]);
    expect(mockClear.mock.invocationCallOrder[0]).toBeLessThan(mockSetFileName.mock.invocationCallOrder[0]);
    expect(currentFileManager.getName()).toBe('Example of beamo');
    expect(currentFileManager.getPath()).toBeNull();
    expect(currentFileManager.isCloudFile).toBe(false);
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
  });

  it('without a work area, the example opens in the document’s own', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');
    await MockXhr.instances[0].onload!();

    expect(mockChangeWorkarea).not.toHaveBeenCalled();
  });

  it('opens the example in the work area it was asked for, once the file is here', async () => {
    useDocumentStore.setState({ workarea: 'fbm1' });

    await loadExampleFile('IMPORT_EXAMPLE_BEAMBOX_2', { workarea: 'fbb2' });

    expect(MockXhr.instances[0].open).toHaveBeenCalledWith(
      'GET',
      expect.stringContaining('examples/beambox_2_example.bvg'),
      true,
    );
    // a failed download would leave the document as it is
    expect(mockChangeWorkarea).not.toHaveBeenCalled();

    MockXhr.instances[0].onerror!();
    mockPopUp.mock.calls[0][0].onRetry();
    await MockXhr.instances[1].onload!();

    expect(mockChangeWorkarea).toHaveBeenCalledTimes(1);
    expect(mockChangeWorkarea).toHaveBeenCalledWith('fbb2');
    expect(mockChangeWorkarea.mock.invocationCallOrder[0]).toBeLessThan(
      mockImportBvgString.mock.invocationCallOrder[0],
    );
    expect(currentFileManager.getName()).toBe('Example of Beambox II');
  });

  it('drops the cloud link of the previous document', async () => {
    currentFileManager.setCloudFile({ name: 'cloud design', uuid: 'cloud-uuid' } as any);

    await loadExampleFile('IMPORT_MATERIAL_TESTING_ENGRAVE');
    await MockXhr.instances[0].onload!();

    expect(currentFileManager.getName()).toBe(getExampleLabel('IMPORT_MATERIAL_TESTING_ENGRAVE'));
    expect(currentFileManager.getPath()).toBeNull();
    expect(currentFileManager.isCloudFile).toBe(false);
  });

  it('keeps the previous document when the user cancels the unsaved-changes prompt', async () => {
    mockToggleUnsavedChangedDialog.mockResolvedValue(false);

    await loadExampleFile('IMPORT_EXAMPLE');

    expect(mockClear).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/Users/me/Documents/previous.beam');
  });

  it('marks the loaded example as having no unsaved changes after importing it', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');
    await MockXhr.instances[0].onload!();

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockImportBvgString).toHaveBeenCalledTimes(1);
    expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(mockImportBvgString.mock.invocationCallOrder[0]).toBeLessThan(
      mockSetHasUnsavedChanges.mock.invocationCallOrder[0],
    );
  });

  it('accepts status 0 from a bundled file:// example', async () => {
    await loadExampleFile('IMPORT_EXAMPLE');

    MockXhr.instances[0].status = 0;
    await MockXhr.instances[0].onload!();

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockImportBvgString).toHaveBeenCalledTimes(1);
  });

  it('does not download when the user cancels the unsaved-changes prompt', async () => {
    mockToggleUnsavedChangedDialog.mockResolvedValue(false);

    await loadExampleFile('IMPORT_EXAMPLE');

    expect(MockXhr.instances).toHaveLength(0);
  });
});

describe('getExampleLabel', () => {
  it('returns the menu label, with distinct labels for the second MOPA color tests', () => {
    expect(getExampleLabel('IMPORT_EXAMPLE')).toBe('Example of beamo');
    expect(getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2')).toBe(
      `${getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR')} - 2`,
    );
    expect(getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2')).toBe(
      `${getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR')} - 2`,
    );
    expect(getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2')).not.toBe(
      getExampleLabel('IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2'),
    );
  });
});

describe('getStarterExampleKey', () => {
  beforeEach(() => {
    mockIsWeb.mockReturnValue(true);
    setPromarkInfo({ laserType: LaserType.Desktop, watt: 20 });
  });

  it.each([
    ['fbm1', 'IMPORT_EXAMPLE'],
    ['fbb1b', 'IMPORT_HELLO_BEAMBOX'],
    ['fbb1p', 'IMPORT_HELLO_BEAMBOX'],
    ['fbb2', 'IMPORT_EXAMPLE_BEAMBOX_2'],
    ['fbm2', 'IMPORT_EXAMPLE_BEAMO_2_LASER'],
    ['fhexa1', 'IMPORT_EXAMPLE_HEXA'],
    ['fhx2rf', 'IMPORT_EXAMPLE_HEXA_RF'],
    ['ado1', 'IMPORT_EXAMPLE_ADOR_LASER'],
    ['flv1', null],
    ['fuv1', null],
    [undefined, null],
  ] as const)('%s → %s', (model, expected) => {
    expect(getStarterExampleKey(model)).toBe(expected);
  });

  it.each([
    [LaserType.Desktop, 'IMPORT_EXAMPLE_PROMARK'],
    [LaserType.MOPA, 'IMPORT_EXAMPLE_PROMARK'],
    [LaserType.UV, null],
  ])('Promark on desktop with laser type %s → %s', (laserType, expected) => {
    mockIsWeb.mockReturnValue(false);
    setPromarkInfo(laserType === LaserType.UV ? { laserType, watt: 5 } : { laserType, watt: 20 });

    expect(getStarterExampleKey('fpm1')).toBe(expected);
  });

  it('offers no Promark example on the web', () => {
    expect(getStarterExampleKey('fpm1')).toBeNull();
  });
});
