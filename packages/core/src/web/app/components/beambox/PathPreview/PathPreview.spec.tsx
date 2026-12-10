const mockGetDevice = jest.fn();
const mockUploadFcode = jest.fn();
const mockCheckBlockedSerial = jest.fn();

jest.mock('@core/helpers/path-preview/draw-commands', () => ({ DrawCommands: jest.fn() }));
jest.mock('@core/helpers/path-preview/draw-commands/GcodePreview', () => ({
  GcodePreview: class {
    g0Time = 0.5;
    g1Time = 0.5;
    getSimTimeInfo = () => ({ a: 0, index: 0, next: [0, 0], position: [0, 0] });
  },
}));
jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: unknown[]) =>
      mockGetDevice(...args),
);
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({
  checkBlockedSerial: (...args: unknown[]) => mockCheckBlockedSerial(...args),
}));
jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  uploadFcode: (...args: unknown[]) => mockUploadFcode(...args),
}));
jest.mock('@core/app/actions/beambox/export-funcs-swiftray', () => ({ dpiTextMap: {} }));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/components/common/ZoomBlock', () => () => null);

const mockTogglePathPreview = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => ({ togglePathPreview: mockTogglePathPreview }) },
}));

const mockShowUnavailableWorkareaAlert = jest.fn();

jest.mock('@core/app/actions/beambox/export/showUnavailableWorkareaAlert', () => ({
  showUnavailableWorkareaAlert: (...args: unknown[]) => mockShowUnavailableWorkareaAlert(...args),
}));

const mockShowFirmwareTooOldAlert = jest.fn();

jest.mock('@core/app/actions/beambox/export/showFirmwareTooOldAlert', () => ({
  showFirmwareTooOldAlert: (...args: unknown[]) => mockShowFirmwareTooOldAlert(...args),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ maxY: 2100, model: 'fbb2', width: 3000 }));
jest.mock('@core/helpers/check-device-status', () => jest.fn());
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/job-origin', () => jest.fn());
jest.mock('@core/helpers/device/get-rotary-ratio', () => jest.fn());
jest.mock('@core/helpers/addOn/rotary', () => ({ getSpinningAxis: jest.fn() }));
jest.mock('@core/helpers/variableText', () => ({}));

const mockMeetRequirement = jest.fn();

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: mockMeetRequirement }));
jest.mock('@core/implementations/dialog', () => ({}));

import PathPreview from './PathPreview';
import { PlayState } from './playState';

// The class's send flow, reached without mounting the WebGL canvas.
interface Internals {
  handleStartHere: () => Promise<void>;
  isTaskLoaded: boolean;
  simTimeMax: number;
  state: { playState: PlayState; sending: null; workspace: { simTime: number } };
}

const createPreview = (simTime: number, playState = PlayState.STOP): Internals => {
  const preview = new PathPreview({}) as unknown as Internals;

  preview.isTaskLoaded = true;
  preview.simTimeMax = 10.5;
  preview.state = { ...preview.state, playState, workspace: { ...preview.state.workspace, simTime } };

  return preview;
};

describe('PathPreview send to machine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetDevice.mockResolvedValue({ device: { model: 'fbb2', serial: 'S', version: '9.9.9' } });
    mockCheckBlockedSerial.mockResolvedValue(true);
    mockMeetRequirement.mockReturnValue(true);
  });

  it('does not open the machine selector at the end of the timeline', async () => {
    await createPreview(10.5).handleStartHere();
    await createPreview(10.5 - 0.1 / 60 / 2).handleStartHere();

    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('does not open the machine selector while playing', async () => {
    await createPreview(0, PlayState.PLAY).handleStartHere();

    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('does not open the machine selector before the task is loaded', async () => {
    const preview = createPreview(0);

    preview.isTaskLoaded = false;
    await preview.handleStartHere();

    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('sends the whole job from the start, as before', async () => {
    await createPreview(0).handleStartHere();

    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).toHaveBeenCalledWith({ model: 'fbb2', serial: 'S', version: '9.9.9' });
  });

  it('ignores a second activation while sending', async () => {
    let resolveDevice: (value: unknown) => void = () => {};

    mockGetDevice.mockReturnValue(new Promise((resolve) => (resolveDevice = resolve)));

    const preview = createPreview(0);
    const first = preview.handleStartHere();

    await preview.handleStartHere();
    resolveDevice({ device: null });
    await first;

    expect(mockGetDevice).toHaveBeenCalledTimes(1);

    mockGetDevice.mockResolvedValue({ device: null });
    await preview.handleStartHere();
    expect(mockGetDevice).toHaveBeenCalledTimes(2);
  });

  it('stops with #804 when the work area is not allowed, ending the preview only for Document Settings', async () => {
    mockGetDevice.mockResolvedValue({ device: { model: 'fbm1', serial: 'S', version: '9.9.9' } });

    const preview = createPreview(0);

    await preview.handleStartHere();

    expect(mockShowUnavailableWorkareaAlert).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).not.toHaveBeenCalled();
    // Cancel leaves the preview as it was
    expect(mockTogglePathPreview).not.toHaveBeenCalled();

    mockShowUnavailableWorkareaAlert.mock.calls[0][0].endsPreview();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('stops with #814 below the usable firmware version', async () => {
    mockMeetRequirement.mockImplementation((key: string) => key !== 'USABLE_VERSION');
    await createPreview(0).handleStartHere();

    expect(mockShowFirmwareTooOldAlert).toHaveBeenCalledWith('fatal-occurred');
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });
});
