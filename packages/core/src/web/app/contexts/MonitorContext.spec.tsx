import AlertConstants from '@core/app/constants/alert-constants';
import { ItemType, Mode } from '@core/app/constants/monitor-constants';

import { MonitorContextProvider } from './MonitorContext';

jest.mock('@core/app/actions/beambox/export-funcs', () => ({ getConvertEngine: jest.fn() }));
jest.mock('@core/helpers/variableText', () => ({ withVariableTextOnly: jest.fn() }));
jest.mock('@core/helpers/device/doZSpeedLimitTest', () => jest.fn());
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/stores/variableText', () => ({ setVariableTextState: jest.fn(), useVariableTextState: {} }));
jest.mock('@core/helpers/api/swiftray-client', () => ({ swiftrayClient: {} }));
jest.mock('@core/helpers/device/promark/apply-lens-profile', () => ({}));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({}));
jest.mock('@core/helpers/device-error-handler', () => ({}));
jest.mock('@core/helpers/error-report/consent', () => ({ withErrorReportConsent: jest.fn() }));
jest.mock('@core/helpers/output-error', () => ({}));
jest.mock('@core/helpers/version-checker', () => jest.fn());

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: any[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2 },
}));

const mockDownloadFile = jest.fn();
const mockStop = jest.fn();
const mockDeleteFile = jest.fn();
const mockFileInfo = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  deleteFile: (...args: any[]) => mockDeleteFile(...args),
  downloadFile: (...args: any[]) => mockDownloadFile(...args),
  fileInfo: (...args: any[]) => mockFileInfo(...args),
  stop: (...args: any[]) => mockStop(...args),
}));

const mockWriteFileDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (...args: any[]) => mockWriteFileDialog(...args),
}));

const createProvider = () => {
  const provider = new MonitorContextProvider({
    device: { model: 'fbm1', name: 'machine', uuid: 'uuid' },
    mode: Mode.FILE,
  } as any);

  provider.state = { ...provider.state, currentPath: ['SD'], highlightedItem: { name: 'a.fc' } as any };
  provider.setState = jest.fn() as any;

  return provider;
};

describe('test MonitorContextProvider onDownload', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should save the downloaded file without an alert', async () => {
    const provider = createProvider();
    const blob = new Blob(['content']);

    mockDownloadFile.mockResolvedValue(['binary', blob]);
    mockWriteFileDialog.mockResolvedValue('/path/a.fc');

    await provider.onDownload();

    expect(mockDownloadFile).toHaveBeenCalledWith('SD', 'a.fc', expect.any(Function));
    expect(mockWriteFileDialog).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('should not alert when the save dialog is cancelled', async () => {
    const provider = createProvider();

    mockDownloadFile.mockResolvedValue(['binary', new Blob(['content'])]);
    mockWriteFileDialog.mockResolvedValue(null);

    await provider.onDownload();

    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('should reset the progress and alert when downloading from the machine fails', async () => {
    const provider = createProvider();

    mockDownloadFile.mockRejectedValue(new Error('timeout'));

    await provider.onDownload();

    expect(mockWriteFileDialog).not.toHaveBeenCalled();
    expect(provider.setState).toHaveBeenCalledWith({ downloadProgress: null });
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledWith({
      message: "Couldn't download the file from the machine. Please try again.",
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
  });

  it('should alert when writing the file fails', async () => {
    const provider = createProvider();

    mockDownloadFile.mockResolvedValue(['binary', new Blob(['content'])]);
    mockWriteFileDialog.mockRejectedValue(new Error('EACCES'));

    await provider.onDownload();

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledWith({
      message: "Couldn't download the file from the machine. Please try again.",
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
  });
});

describe('test MonitorContextProvider onDeleteFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deletes once, refreshes the listing and clears the selection', async () => {
    const provider = createProvider();

    provider.state = { ...provider.state, highlightedItem: { name: 'a.fc', type: ItemType.FILE } };
    mockDeleteFile.mockResolvedValue({});

    await provider.onDeleteFile('SD', 'a.fc');

    expect(mockDeleteFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteFile).toHaveBeenCalledWith('SD', 'a.fc');
    expect(provider.setState).toHaveBeenCalledWith({ shouldUpdateFileList: true });
    expect(provider.setState).toHaveBeenCalledWith({ highlightedItem: {} });
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('refreshes the listing and rejects when the machine refuses', async () => {
    const provider = createProvider();

    mockDeleteFile.mockRejectedValue(new Error('refused'));

    await expect(provider.onDeleteFile('SD', 'a.fc')).rejects.toThrow('refused');
    expect(provider.setState).toHaveBeenCalledWith({ shouldUpdateFileList: true });
    expect(provider.setState).not.toHaveBeenCalledWith({ highlightedItem: {} });
  });
});

describe('test MonitorContextProvider onSelectFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stays in the File tab and rejects when the file info cannot be read', async () => {
    const provider = createProvider();

    mockFileInfo.mockResolvedValue(null);

    await expect(provider.onSelectFile('a.fc', undefined)).rejects.toThrow();
    expect(mockFileInfo).toHaveBeenCalledWith('SD', 'a.fc');
    expect(provider.setState).not.toHaveBeenCalled();
  });
});

describe('test MonitorContextProvider onStop', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('sends one abort and shows nothing when the machine confirms', async () => {
    const provider = createProvider();

    mockStop.mockResolvedValue({ status: 'ok' });

    await provider.onStop();

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledWith();
    expect(mockOpenMessage).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('shows an error message and never a success when the abort is not confirmed', async () => {
    const provider = createProvider();

    mockStop.mockRejectedValue(new Error('timeout'));

    await expect(provider.onStop()).resolves.toBeUndefined();

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: "Couldn't confirm that the job stopped. Check the machine.",
      level: 2,
    });
    expect(provider.setState).not.toHaveBeenCalled();
  });
});
