import DoorChecker from './DoorChecker';

const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

const mockGetDoorOpen = jest.fn();
const mockRawGetDoorOpen = jest.fn();
const mockCurrentControlMode = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  get currentControlMode() {
    return mockCurrentControlMode();
  },
  getDoorOpen: (...args: any[]) => mockGetDoorOpen(...args),
  rawGetDoorOpen: (...args: any[]) => mockRawGetDoorOpen(...args),
}));

describe('test DoorChecker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentControlMode.mockReturnValue('');
    mockGetDoorOpen.mockResolvedValue({ value: '1' });
  });

  it('should show the default door message', async () => {
    const checker = new DoorChecker();

    expect(await checker.checkDoorClosed(true)).toBe(false);
    expect(mockPopUpError).toHaveBeenCalledWith({
      caption: 'Door Opened',
      message: 'Please close the door before restarting the camera preview.',
    });
  });

  it('should show the custom door message when provided', async () => {
    const checker = new DoorChecker({ openErrorMessage: 'custom message' });

    expect(await checker.checkDoorClosed(true)).toBe(false);
    expect(mockPopUpError).toHaveBeenCalledWith({ caption: 'Door Opened', message: 'custom message' });
  });

  it('should not pop up when showError is false or the door is closed', async () => {
    const checker = new DoorChecker({ openErrorMessage: 'custom message' });

    expect(await checker.checkDoorClosed(false)).toBe(false);
    mockCurrentControlMode.mockReturnValue('raw');
    mockRawGetDoorOpen.mockResolvedValue({ interlock: 0 });
    expect(await checker.checkDoorClosed(true)).toBe(true);
    expect(mockPopUpError).not.toHaveBeenCalled();
  });
});
