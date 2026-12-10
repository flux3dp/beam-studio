const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/beambox/constant', () => ({ adorModels: new Set(), nxModels: new Set() }));
jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/initState', () => ({ initState: jest.fn() }));

const mockSetHasUnsavedChanges = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  setHasUnsavedChanges: (...args: unknown[]) => mockSetHasUnsavedChanges(...args),
}));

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
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/helpers/layer/layer-helper', () => ({ getAllLayers: () => [] }));
jest.mock('../checkFeature', () => jest.requireActual('@mocks/@core/helpers/checkFeature'));

import alertConstants from '@core/app/constants/alert-constants';

import { loadExampleFile } from './exampleFiles';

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
