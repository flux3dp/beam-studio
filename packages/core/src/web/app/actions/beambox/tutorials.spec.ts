const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockShowTutorial = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({ showTutorial: (...args: any[]) => mockShowTutorial(...args) }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/constants/tutorial-constants', () => ({
  generateInterfaceTutorial: () => 'interface-tutorial',
  generateNewUserTutorial: (model: string) => `new-user-tutorial-${model}`,
}));

const mockRegister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: any[]) => mockRegister(...args) },
}));

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: any[]) =>
      mockGetDevice(...args),
);

const mockOpenMachineSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup', () => ({
  openMachineSetup: (...args: any[]) => mockOpenMachineSetup(...args),
}));

import tutorials from './tutorials';

describe('test tutorials', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const machineFound = () =>
    mockRegister.mockImplementation((_id, onDevices) => {
      // a later update: registering hands back the unregister function first
      setTimeout(() => onDevices([{ uuid: 'mock-uuid' }]), 100);

      return jest.fn();
    });
  const noMachine = () => mockRegister.mockReturnValue(jest.fn());

  test('starts the new-user tutorial for the picked machine', async () => {
    machineFound();
    mockGetDevice.mockResolvedValue({ device: { model: 'fbm2' } });

    const callback = jest.fn();
    const onSkip = jest.fn();
    const started = tutorials.startNewUserTutorial(callback, onSkip);

    await jest.advanceTimersByTimeAsync(100);
    await started;
    expect(mockShowTutorial).toHaveBeenCalledWith('new-user-tutorial-fbm2', callback);
    expect(onSkip).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('reports a skip when no machine is picked', async () => {
    machineFound();
    mockGetDevice.mockResolvedValue({ device: null });

    const onSkip = jest.fn();
    const started = tutorials.startNewUserTutorial(jest.fn(), onSkip);

    await jest.advanceTimersByTimeAsync(100);
    await started;
    expect(mockShowTutorial).not.toHaveBeenCalled();
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledWith({
      message: 'You skipped the tutorial. You can start it later from Help > Getting Started Tutorial.',
    });
  });

  test('offers setup, retry and skip when no machine is found, and reports the skip', async () => {
    noMachine();

    const onSkip = jest.fn();
    const started = tutorials.startNewUserTutorial(jest.fn(), onSkip);

    await jest.advanceTimersByTimeAsync(3000);
    await started;
    expect(mockGetDevice).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const { buttons } = mockPopUp.mock.calls[0][0];

    expect(buttons.map(({ label }: { label: string }) => label)).toEqual(['Set Connection', 'Retry', 'Skip']);
    expect(onSkip).not.toHaveBeenCalled();

    // retrying keeps the way out: still no machine, then skip
    buttons[1].onClick();
    await jest.advanceTimersByTimeAsync(3000);
    expect(mockPopUp).toHaveBeenCalledTimes(2);
    mockPopUp.mock.calls[1][0].buttons[2].onClick();
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledTimes(3);
  });

  test('Set Connection opens setup over the editor and settles the tutorial as not started, once', async () => {
    noMachine();

    const callback = jest.fn();
    const onSkip = jest.fn();
    const started = tutorials.startNewUserTutorial(callback, onSkip);

    await jest.advanceTimersByTimeAsync(3000);
    await started;

    const { buttons } = mockPopUp.mock.calls[0][0];

    buttons[0].onClick();
    expect(mockOpenMachineSetup).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
    // nothing advances by itself: no tutorial, no second prompt
    expect(callback).not.toHaveBeenCalled();
    expect(mockShowTutorial).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  test('the no-machine alert points to the interface tour, and Esc takes the Skip path', async () => {
    noMachine();

    const onSkip = jest.fn();
    const started = tutorials.startNewUserTutorial(jest.fn(), onSkip);

    await jest.advanceTimersByTimeAsync(3000);
    await started;

    const { buttons, message } = mockPopUp.mock.calls[0][0];

    expect(message).toBe(
      'No machine found. To explore the interface without a machine, choose Skip, then open Help > Interface Tour.',
    );
    // Esc presses the dismiss button: only Skip is one, so Set Connection and Retry never run on Esc
    expect(buttons.map(({ isDismiss }: { isDismiss?: boolean }) => !!isDismiss)).toEqual([false, false, true]);
    buttons[2].onClick();
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenLastCalledWith({
      message: 'You skipped the tutorial. You can start it later from Help > Getting Started Tutorial.',
    });
  });
});
