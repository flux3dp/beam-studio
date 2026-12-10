const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockCalibrateCamera = jest.fn();

jest.mock('@core/app/components/dialogs/camera', () => ({
  calibrateCamera: (...args: unknown[]) => mockCalibrateCamera(...args),
}));

const mockRead = jest.fn();
const mockWrite = jest.fn();

jest.mock('../api/alert-config', () => ({
  read: (...args: unknown[]) => mockRead(...args),
  write: (...args: unknown[]) => mockWrite(...args),
}));

const mockCheckConnection = jest.fn();

jest.mock('../api/discover', () => ({
  discoverManager: { checkConnection: () => mockCheckConnection() },
}));

jest.mock('../device/get-device', () => jest.fn().mockResolvedValue({ device: null }));

jest.mock('../i18n', () => ({
  lang: {
    topbar: { menu: { calibrate_beambox_camera: 'Calibrate Camera' } },
    tutorial: { suggest_calibrate_camera_first: 'Calibrate first?' },
  },
}));

const mockIsWeb = jest.fn();

jest.mock('../is-web', () => () => mockIsWeb());

import showFirstCalibrationDialog from './showFirstCalibrationDialog';

describe('test showFirstCalibrationDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // answer No whenever the question is asked
    mockPopUp.mockImplementation(({ onNo }) => onNo());
  });

  describe('desktop', () => {
    beforeEach(() => {
      mockIsWeb.mockReturnValue(false);
      mockCheckConnection.mockReturnValue(false);
    });

    test('new user whose setup marked calibration handled is not asked', async () => {
      mockRead.mockReturnValue(true);

      await expect(showFirstCalibrationDialog(true)).resolves.toBe(true);
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockWrite).not.toHaveBeenCalled();
    });

    test.each([false, undefined])('new user with flag %s is asked', async (flag) => {
      mockRead.mockReturnValue(flag);

      await expect(showFirstCalibrationDialog(true)).resolves.toBe(false);
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockWrite).toHaveBeenCalledWith('done-first-cali', true);
    });

    test('existing user with flag unset is asked', async () => {
      mockRead.mockReturnValue(undefined);

      await showFirstCalibrationDialog(false);
      expect(mockPopUp).toHaveBeenCalledTimes(1);
    });
  });

  describe('web', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      mockIsWeb.mockReturnValue(true);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('without a machine connection nothing is asked', async () => {
      mockRead.mockReturnValue(undefined);
      mockCheckConnection.mockReturnValue(false);

      const promise = showFirstCalibrationDialog(true);

      await jest.advanceTimersByTimeAsync(1000);
      await expect(promise).resolves.toBe(true);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('with a connection and flag unset the question is asked', async () => {
      mockRead.mockReturnValue(undefined);
      mockCheckConnection.mockReturnValue(true);

      await expect(showFirstCalibrationDialog(false)).resolves.toBe(false);
      expect(mockPopUp).toHaveBeenCalledTimes(1);
    });
  });
});
