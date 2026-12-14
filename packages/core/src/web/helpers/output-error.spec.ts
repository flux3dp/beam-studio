import storage from '@core/implementations/storage';

const mockGetAll = jest.fn();

jest.mock('@core/helpers/logger', () => () => ({ getAll: () => mockGetAll() }));

const mockReadFile = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({ readFile: (...args: any[]) => mockReadFile(...args) }));
jest.mock('@core/implementations/os', () => ({ arch: () => 'arm64', release: () => '22.4.0' }));

const mockWriteFileDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (...args: any[]) => mockWriteFileDialog(...args),
}));

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: any[]) => mockOpen(...args) }));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/helpers/api/swiftray-client', () => ({ swiftrayClient: { version: '1.2.3' } }));
jest.mock('@core/app/components/dialogs/PrintAndCut/utils/align/alignLog', () => ({
  getPrintAndCutReport: () => 'pnc-report',
}));

import outputError from './output-error';

const logs = {
  discover: [{ 'uuid-1': { model: 'fbb2', name: "Alice's Beambox", serial: 'SN1' } }],
  generic: 'generic',
  swiftray: 'swiftray',
  websocket: [{ log: ['> select_font /Users/alice/Library/Fonts/a.ttf string'], url: '/ws/utils' }],
};

describe('getOutput', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    storage.set('recent_files', ['/Users/alice/Desktop/a.beam']);
    storage.set('auto-save-config', { directory: 'C:\\Users\\alice\\Documents', enabled: true } as any);
    storage.set('active-lang', 'en');
    mockGetAll.mockReturnValue(logs);
    window.FLUX.logFile = '/tmp/backend.log';
    window.electron = {} as any;
    mockReadFile.mockReturnValue('line1 /Users/alice/Library/Preferences/\nline2\nline3');
  });

  test('manual report retains user preferences but hides machine credentials and private paths', () => {
    mockGetAll.mockReturnValue({ ...logs, discover: [{ abc: { model: 'fbb2', plaintext_password: 'hide-this' } }] });

    const text = outputError.getOutput({ manual: true }).join('');

    expect(text).toContain('active-lang=en');
    expect(text).toContain('[hidden]');
    expect(text).toContain('auto-save-config={"enabled":true}');
    expect(text).not.toMatch(/hide-this|alice|recent_files/);
  });

  test('a truncated private key and a Swiftray upload never leak or swallow later diagnostics', () => {
    mockGetAll.mockReturnValue({
      ...logs,
      swiftray: [{ action: 'upload', params: { data: 'private-artwork' } }],
      websocket: [{ log: ['> -----BEGIN RSA PRIVATE KEY-----\npartial-secret...'] }],
    });

    const text = outputError.getOutput({ manual: true }).join('');

    expect(text).not.toMatch(/PRIVATE KEY|partial-secret|private-artwork/);
    expect(text).toContain('active-lang=en');
    expect(text).toContain('======::generic::======');
  });

  test('without scrub the report is complete and keeps user paths and machine names', () => {
    const text = outputError.getOutput().join('');

    expect(text).toContain('recent_files=["/Users/alice/Desktop/a.beam"]');
    expect(text).toContain("Alice's Beambox");
    expect(text).toContain('select_font /Users/alice/Library/Fonts/a.ttf');
    expect(text).toContain('line1 /Users/alice/Library/Preferences/');
  });

  test('with scrub the denylisted keys are gone, names become models and home paths become ~', () => {
    const text = outputError.getOutput({ scrub: true }).join('');

    expect(text).not.toContain('recent_files');
    expect(text).not.toContain('auto-save-config');
    expect(text).toContain('active-lang=en');
    expect(text).not.toContain('Alice');
    expect(text).toContain('"name": "fbb2"');
    expect(text).toContain('select_font ~/Library/Fonts/a.ttf');
    expect(text).toContain('line1 ~/Library/Preferences/');
    expect(text).not.toContain('/Users/alice');
  });

  test('maxLength caps the whole report and the fluxghost log absorbs the cut, newest lines kept', () => {
    const rest = outputError.getOutput({ maxLength: 0 }).join('');
    const text = outputError.getOutput({ maxLength: rest.length + 'line2\nline3'.length }).join('');

    expect(rest).toContain('======::backend::======\n[... truncated for upload ...]\n\n\n======::ws::======');
    expect(text).toContain('======::backend::======\n[... truncated for upload ...]\nline2\nline3');
    expect(text).not.toContain('line1');
    expect(text.length).toBeLessThanOrEqual(rest.length + 'line2\nline3'.length);
  });

  test('a backend log within the limit is not marked', () => {
    const text = outputError.getOutput({ maxLength: 100_000 }).join('');

    expect(text).not.toContain('truncated');
    expect(text).toContain('line1');
  });
});

describe('downloadErrorLog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    mockGetAll.mockReturnValue(logs);
    window.FLUX.logFile = '/tmp/backend.log';
    mockReadFile.mockReturnValue('backend');
    mockIsWeb.mockReturnValue(false);
    mockPopUp.mockImplementationOnce(({ buttons }) => {
      buttons[2].onClick();
      mockPopUp.mockClear();
    });
    jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('cancelling collection never opens a save prompt', async () => {
    mockPopUp.mockReset().mockImplementationOnce(({ onClose }) => onClose());
    await outputError.downloadErrorLog();
    expect(mockWriteFileDialog).not.toHaveBeenCalled();
  });

  test('the TXT alternative produces the legacy format without firmware access', async () => {
    mockPopUp.mockReset().mockImplementationOnce(({ buttons }) => buttons[1].onClick());
    mockWriteFileDialog.mockResolvedValue('/tmp/support.txt');
    await outputError.downloadErrorLog();
    expect(mockWriteFileDialog.mock.calls[0][2]).toBe('bug_report_1700000000.txt');
    expect(await mockWriteFileDialog.mock.calls[0][0]()).toContain('======::storage::======');
  });

  test('desktop: shows the saved file name with Close and Contact Support', async () => {
    mockWriteFileDialog.mockResolvedValue('C:\\Users\\alice\\Desktop\\my <report>.txt');

    await outputError.downloadErrorLog();

    expect(mockWriteFileDialog).toHaveBeenCalledWith(
      expect.any(Function),
      'Bug Report',
      'bug_report_1700000000.zip',
      expect.any(Array),
    );
    expect(mockPopUpError).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const args = mockPopUp.mock.calls[0][0];

    expect(args.caption).toBe('Bug Report');
    expect(args.message).toBe(
      'To report this problem, attach the file you saved, “my &lt;report&gt;.txt”, to the FLUX support form.',
    );
    expect(args.buttonLabels).toEqual(['Close', 'Contact Support']);
    expect(args.primaryButtonIndex).toBe(1);

    args.callbacks[0]();
    expect(mockOpen).not.toHaveBeenCalled();
    args.callbacks[1]();
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/requests/new');
  });

  test('desktop: a posix path keeps only the base name', async () => {
    mockWriteFileDialog.mockResolvedValue('/Users/alice/Desktop/renamed.txt');

    await outputError.downloadErrorLog();

    expect(mockPopUp.mock.calls[0][0].message).toContain('“renamed.txt”');
  });

  test('desktop: cancelling the save dialog shows nothing', async () => {
    mockWriteFileDialog.mockResolvedValue(null);

    await outputError.downloadErrorLog();

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  test('web: tells the user which downloaded file to attach', async () => {
    mockIsWeb.mockReturnValue(true);
    mockWriteFileDialog.mockResolvedValue(null);

    await outputError.downloadErrorLog();

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.calls[0][0].message).toBe(
      'When the download finishes, attach “bug_report_1700000000.zip” to the FLUX support form to report the problem.',
    );
  });

  test('a failure while saving shows only the error alert', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockWriteFileDialog.mockRejectedValue(new Error('disk full'));

    await outputError.downloadErrorLog();

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockPopUpError.mock.calls[0][0]).toMatchObject({
      buttonLabels: ['Close'],
      message: 'Couldn’t create the bug report file. Please try again.',
    });
  });
});
