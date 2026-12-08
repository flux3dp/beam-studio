import React, { useEffect } from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import progressCaller from '@core/app/actions/progress-caller';
import { bb2WideAngleCameraPnpPoints, hx2WideAngleCameraPnpPoints } from '@core/app/constants/fisheyeCameraConstants';
import i18n from '@core/helpers/i18n';

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  openSteppingProgress: jest.fn(),
  popById: jest.fn(),
  update: jest.fn(),
}));

const mockSolvePnPCalculate = jest.fn();

jest.mock('@core/helpers/api/camera-calibration', () => ({
  cameraCalibrationApi: { solvePnPCalculate: (...args: any[]) => mockSolvePnPCalculate(...args) },
}));

jest.mock('@core/helpers/check-device-status', () => async () => true);

const mockGetFocalDistance = jest.fn();

jest.mock(
  '@core/helpers/device/camera/getFocalDistance',
  () =>
    (...args: any[]) =>
      mockGetFocalDistance(...args),
);

jest.mock('@core/helpers/device/jsonDataHelper', () => ({ uploadJson: jest.fn() }));

const mockMachine = { model: 'fhx2rf' };

jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return { info: { model: mockMachine.model } };
  },
  doBB2Calibration: jest.fn(),
  doHexaRfCalibration: jest.fn(),
}));

const mockAutoSolvePnP = jest.fn();

jest.mock(
  '../common/autoSolvePnP',
  () =>
    (...args: any[]) =>
      mockAutoSolvePnP(...args),
);

/** platform moves in the order they happened */
let moves: number[];
/** runs during a platform move, e.g. to close the dialog meanwhile */
let mockDuringMove: ((dz: number) => void) | undefined;

jest.mock('../common/moveZRel', () => ({
  moveZRel: async (dz: number) => {
    moves.push(dz);
    mockDuringMove?.(dz);
  },
}));

const mockShowHighResidualAlert = jest.fn();

jest.mock(
  '../common/showHighResidualAlert',
  () =>
    (...args: any[]) =>
      mockShowHighResidualAlert(...args),
);

jest.mock('../common/checkpointData', () => ({ applyCheckpointData: async () => true }));
jest.mock('../common/downloadCalibrationFile', () => jest.fn());

const mockShowNotEnoughMarksAlert = jest.fn();

jest.mock(
  '../common/showNotEnoughMarksAlert',
  () =>
    (...args: any[]) =>
      mockShowNotEnoughMarksAlert(...args),
);

jest.mock('../common/SolvePnP', () => ({ initialPoints }: any) => (
  <div data-testid="solve-pnp">{JSON.stringify(initialPoints ?? null)}</div>
));
jest.mock('../common/ChArUco', () => () => <div data-testid="charuco" />);
jest.mock('../common/CheckPnP', () => ({ dh, onBack, onNext, title }: any) => (
  <div data-testid="check-pnp">
    <div data-testid="title">{title}</div>
    <div data-testid="check-dh">{dh}</div>
    <button onClick={onBack} type="button">
      check-back
    </button>
    <button onClick={onNext} type="button">
      check-next
    </button>
  </div>
));
jest.mock('../common/Instruction', () => ({ buttons, contentBeforeSteps, title }: any) => (
  <div data-testid="instruction">
    <div data-testid="title">{title}</div>
    <div data-testid="content">{contentBeforeSteps}</div>
    {buttons.map(({ label, onClick }: any) => (
      <button key={label} onClick={onClick} type="button">
        {label}
      </button>
    ))}
  </div>
));
// like the real one: runs the process it is given, then onNext; two processing steps in a row share the instance
jest.mock('../common/ProcessingDialog', () => ({ onNext, process }: any) => {
  useEffect(() => {
    process().then(() => onNext());
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [process]);

  return <div data-testid="processing" />;
});

import WideAngleCamera from './index';

const t = i18n.lang.calibration;
const quadrant = (v: any) => ({ bottomLeft: v, bottomRight: v, topLeft: v, topRight: v });
const solved = {
  highResidual: false,
  imgPoints: quadrant([
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]),
  rms: 0.4,
  rvecs: quadrant([[1]]),
  success: true,
  tvecs: quadrant([[2]]),
};
const mockOnClose = jest.fn();
const click = (utils: ReturnType<typeof render>, label: string) =>
  act(async () => {
    fireEvent.click(utils.getByText(label));
  });
const settle = (utils: ReturnType<typeof render>) =>
  waitFor(() => expect(utils.queryByTestId('processing')).not.toBeInTheDocument());

/** skip the pattern capture, engrave, and stop on the instruction of the first height */
const toFirstInstruction = async () => {
  const utils = render(<WideAngleCamera currentData={{ d: [[0]], k: [[1]] }} onClose={mockOnClose} />);

  await click(utils, i18n.lang.global.skip);
  await click(utils, t.start_engrave);
  await waitFor(() => expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_open_the_lid));

  return utils;
};

/** Next on the instruction of a height, until the processing steps that follow are over */
const runAutoStep = async (utils: ReturnType<typeof render>, calls: number) => {
  await click(utils, t.next);
  await waitFor(() => expect(mockAutoSolvePnP).toHaveBeenCalledTimes(calls));
  await settle(utils);
};

const startPoints = (offset: number) => Array.from({ length: 4 }, (_, i) => [offset + i, i * 10]);
const imgPoints = {
  bottomLeft: startPoints(20),
  bottomRight: startPoints(30),
  topLeft: startPoints(0),
  topRight: startPoints(10),
};

describe('WideAngleCamera automatic solve steps', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    moves = [];
    mockDuringMove = undefined;
    mockMachine.model = 'fhx2rf';
    // the focus height, then the lower one each time the platform goes down
    mockGetFocalDistance.mockResolvedValueOnce(-2.5).mockResolvedValue(-42.5);
    mockAutoSolvePnP.mockResolvedValue(solved);
    mockSolvePnPCalculate.mockResolvedValue({ data: { rvec: [[3]], tvec: [[4]] }, success: true });
  });

  afterEach(() => jest.restoreAllMocks());

  test('fhx2rf: finds the marks at both heights with its ladder and limits, with no drag screen', async () => {
    const utils = await toFirstInstruction();

    expect(utils.getByTestId('title')).toHaveTextContent(`${t.step} 4/5`);
    await runAutoStep(utils, 1);

    const options = mockAutoSolvePnP.mock.calls[0][0];

    expect(options).toMatchObject({ cameraIndex: 1, dh: -2.5, points: hx2WideAngleCameraPnpPoints });
    expect(options.exposureRounds[0]).toEqual([10]);
    expect(options.rMax).toBe(2.5);
    expect(options.tightTol).toBe(5);
    expect(utils.getByTestId('check-pnp')).toBeInTheDocument();
    expect(utils.getByTestId('title')).toHaveTextContent(`${t.step} 4/5`);
    // the other five regions are solved from the same marks
    expect(mockSolvePnPCalculate).toHaveBeenCalledTimes(5);
    expect(utils.queryByTestId('solve-pnp')).not.toBeInTheDocument();
    expect(moves).toEqual([]);

    // an automatic first height goes straight on: no instruction before the platform moves
    await click(utils, 'check-next');
    await waitFor(() => expect(mockAutoSolvePnP).toHaveBeenCalledTimes(2));
    await settle(utils);

    expect(moves).toEqual([-40]);
    expect(mockAutoSolvePnP.mock.calls[1][0].dh).toBe(-42.5);
    expect(utils.getByTestId('check-dh')).toHaveTextContent('-42.5');
    expect(utils.getByTestId('title')).toHaveTextContent(`${t.step} 5/5`);
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  test('fbb2: its own ladder and marks, with the limits of the backend', async () => {
    mockMachine.model = 'fbb2';

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);

    const options = mockAutoSolvePnP.mock.calls[0][0];

    expect(options.points).toBe(bb2WideAngleCameraPnpPoints);
    expect(options.exposureRounds[0]).toEqual([40]);
    expect(options).not.toHaveProperty('rMax');
    expect(options).not.toHaveProperty('tightTol');
    expect(utils.getByTestId('check-pnp')).toBeInTheDocument();
  });

  test('falls back to the drag screens with a backend that lacks the commands', async () => {
    mockAutoSolvePnP.mockResolvedValue({ reason: 'UNSUPPORTED', success: false });

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);

    expect(utils.getByTestId('solve-pnp')).toBeInTheDocument();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  test('reports missing marks with the number found and returns to the instruction', async () => {
    mockAutoSolvePnP.mockResolvedValueOnce({ matched: 12, reason: 'NOT_ENOUGH_MARKS', success: false });

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);

    expect(mockPopUpError).not.toHaveBeenCalled();
    expect(mockShowNotEnoughMarksAlert).toHaveBeenCalledWith(expect.objectContaining({ found: 12, total: 16 }));
    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_open_the_lid);
    expect(moves).toEqual([]);

    // Next starts it again
    await runAutoStep(utils, 2);
    expect(utils.getByTestId('check-pnp')).toBeInTheDocument();
  });

  test('the manual steps chosen at the first height start from the found points, and the lower height is automatic again', async () => {
    mockAutoSolvePnP.mockResolvedValueOnce({ imgPoints, matched: 14, reason: 'NOT_ENOUGH_MARKS', success: false });

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    await act(async () => {
      await mockShowNotEnoughMarksAlert.mock.calls[0][0].onManual();
    });

    // the first drag screen is the top-left quadrant; the platform stays where it is
    expect(utils.getByTestId('solve-pnp')).toHaveTextContent(JSON.stringify(imgPoints.topLeft));
    expect(moves).toEqual([]);
  });

  test('the manual steps chosen at the lower height lower the platform again and start from the found points', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockResolvedValueOnce({ imgPoints, matched: 13, reason: 'NOT_ENOUGH_MARKS', success: false });
    await click(utils, 'check-next');
    await waitFor(() => expect(mockShowNotEnoughMarksAlert).toHaveBeenCalledTimes(1));

    // down for the capture, up to rest on the instruction
    expect(moves).toEqual([-40, 40]);
    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_move_platform);

    await act(async () => {
      await mockShowNotEnoughMarksAlert.mock.calls[0][0].onManual();
    });

    expect(moves).toEqual([-40, 40, -40]);
    expect(utils.getByTestId('solve-pnp')).toHaveTextContent(JSON.stringify(imgPoints.topLeft));
  });

  test('a failure at the lower height raises the platform, and Next lowers it again', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockResolvedValueOnce({ reason: 'NO_IMAGE', success: false });
    await click(utils, 'check-next');
    await waitFor(() => expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_move_platform));

    expect(moves).toEqual([-40, 40]);
    expect(mockPopUpError).toHaveBeenCalledTimes(1);

    await runAutoStep(utils, 3);

    expect(moves).toEqual([-40, 40, -40]);
    expect(utils.getByTestId('check-dh')).toHaveTextContent('-42.5');
  });

  test('high residual at the lower height: waits on the instruction, Continue Anyway lowers the platform', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockResolvedValueOnce({ ...solved, highResidual: true, rms: 3 });
    await click(utils, 'check-next');
    await waitFor(() => expect(mockShowHighResidualAlert).toHaveBeenCalledTimes(1));

    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_move_platform);
    expect(moves).toEqual([-40, 40]);

    const { isAdvanced, onContinue } = mockShowHighResidualAlert.mock.calls[0][0];

    expect(isAdvanced).toBe(true);
    await act(async () => {
      await onContinue();
    });
    await settle(utils);

    expect(moves).toEqual([-40, 40, -40]);
    expect(utils.getByTestId('check-dh')).toHaveTextContent('-42.5');
  });

  test('high residual: capturing the pattern again is offered', async () => {
    mockAutoSolvePnP.mockResolvedValueOnce({ ...solved, highResidual: true, rms: 3 });

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    await act(async () => {
      mockShowHighResidualAlert.mock.calls[0][0].onRecapture();
    });

    expect(utils.getByTestId('charuco')).toBeInTheDocument();
  });

  test('Back from the check step leads to the instruction after an automatic solve', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    await click(utils, 'check-back');

    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_open_the_lid);
    expect(utils.queryByTestId('solve-pnp')).not.toBeInTheDocument();
  });

  test('never stays on the spinner when the step throws', async () => {
    mockAutoSolvePnP.mockRejectedValueOnce(new Error('socket closed'));

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);

    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_open_the_lid);
  });

  test('closing the dialog during the capture stops it: nothing is solved afterwards', async () => {
    let finish: (res: typeof solved) => void = () => {};

    mockAutoSolvePnP.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    const utils = await toFirstInstruction();

    await click(utils, t.next);
    await waitFor(() => expect(mockAutoSolvePnP).toHaveBeenCalledTimes(1));
    expect(mockAutoSolvePnP.mock.calls[0][0].isCancelled()).toBe(false);
    utils.unmount();
    expect(mockAutoSolvePnP.mock.calls[0][0].isCancelled()).toBe(true);
    await act(async () => {
      finish(solved);
    });

    expect(mockSolvePnPCalculate).not.toHaveBeenCalled();
    expect(mockShowHighResidualAlert).not.toHaveBeenCalled();
  });

  test('closing the dialog at the lower height: a later failure neither alerts nor moves the platform', async () => {
    let fail: (error: Error) => void = () => {};

    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    await click(utils, 'check-next');
    await waitFor(() => expect(mockAutoSolvePnP).toHaveBeenCalledTimes(2));
    utils.unmount();
    await act(async () => {
      fail(new Error('timeout'));
    });

    expect(mockPopUpError).not.toHaveBeenCalled();
    expect(moves).toEqual([-40]);
  });

  test('Cancel on the progress stops the capture and keeps nothing, even when the marks came back', async () => {
    let finish: (res: typeof solved) => void = () => {};

    mockAutoSolvePnP.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    const utils = await toFirstInstruction();

    await click(utils, t.next);
    await waitFor(() => expect(mockAutoSolvePnP).toHaveBeenCalledTimes(1));
    expect(mockAutoSolvePnP.mock.calls[0][0].isCancelled()).toBe(false);
    (progressCaller.openSteppingProgress as jest.Mock).mock.calls[0][0].onCancel();
    expect(mockAutoSolvePnP.mock.calls[0][0].isCancelled()).toBe(true);
    await act(async () => {
      finish(solved);
    });
    await settle(utils);

    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_open_the_lid);
    expect(mockSolvePnPCalculate).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  test('a failure at the lower height leaves Back from the first check leading to its instruction', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockResolvedValueOnce({ reason: 'NO_IMAGE', success: false });
    await click(utils, 'check-next');
    await waitFor(() => expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_move_platform));
    await click(utils, t.back);
    await click(utils, 'check-back');

    expect(utils.getByTestId('content')).toHaveTextContent(t.solve_pnp_open_the_lid);
    expect(utils.queryByTestId('solve-pnp')).not.toBeInTheDocument();
  });

  test('high residual at the lower height: closing the dialog while the platform goes up shows no warning', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockResolvedValueOnce({ ...solved, highResidual: true, rms: 3 });
    mockDuringMove = (dz) => {
      if (dz === 40) utils.unmount();
    };
    await click(utils, 'check-next');
    await waitFor(() => expect(moves).toEqual([-40, 40]));
    await act(async () => {});

    expect(mockShowHighResidualAlert).not.toHaveBeenCalled();
  });

  test('high residual at the lower height: Continue Anyway after the dialog was closed leaves the platform up', async () => {
    const utils = await toFirstInstruction();

    await runAutoStep(utils, 1);
    mockAutoSolvePnP.mockResolvedValueOnce({ ...solved, highResidual: true, rms: 3 });
    await click(utils, 'check-next');
    await waitFor(() => expect(mockShowHighResidualAlert).toHaveBeenCalledTimes(1));

    const { onContinue } = mockShowHighResidualAlert.mock.calls[0][0];

    utils.unmount();
    await act(async () => {
      await onContinue();
    });

    expect(moves).toEqual([-40, 40]);
  });
});
