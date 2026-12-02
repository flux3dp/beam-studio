import React, { useEffect } from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { getTagCorners, getTagOuterCorners } from '@core/helpers/device/promark/calibration-tags';
import i18n from '@core/helpers/i18n';

const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: jest.fn(),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: jest.fn(),
}));

jest.mock('@core/app/constants/workarea-constants', () => ({ getWorkarea: () => ({ height: 220, width: 220 }) }));

const mockUpdateData = jest.fn();
const mockAutoPnPTags = jest.fn();
const mockSolvePnPCalculate = jest.fn();

jest.mock('@core/helpers/api/camera-calibration', () => ({
  cameraCalibrationApi: {
    autoPnPTags: (...args: any[]) => mockAutoPnPTags(...args),
    solvePnPCalculate: (...args: any[]) => mockSolvePnPCalculate(...args),
    updateData: (...args: any[]) => mockUpdateData(...args),
  },
}));

jest.mock('@core/helpers/check-device-status', () => () => Promise.resolve(true));
jest.mock('@core/helpers/device/promark/apply-lens-profile', () => ({
  applyLensProfile: () => Promise.resolve(true),
  getJobLens: () => 'lens',
}));

const mockLoadTagTask = jest.fn();

jest.mock('@core/helpers/device/promark/calibration', () => ({
  loadCameraCalibrationTagTask: (...args: any[]) => mockLoadTagTask(...args),
}));
jest.mock('@core/helpers/device/promark/camera-rotation', () => ({
  getInitialCameraRotation: () => true,
  isCameraRotated: () => true,
}));
jest.mock('@core/helpers/device/promark/promark-data-store', () => ({ get: jest.fn(), set: jest.fn() }));

const mockDoPromarkCalibration = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  currentDevice: { info: { model: 'fpm1' } },
  doPromarkCalibration: (...args: any[]) => mockDoPromarkCalibration(...args),
}));

const mockGetPicture = jest.fn();
const mockEndWebcam = jest.fn();

jest.mock('@core/helpers/webcam-helper', () => ({
  connectWebcam: () => Promise.resolve({ end: mockEndWebcam, getPicture: mockGetPicture }),
}));

const mockShowNotEnoughMarksAlert = jest.fn();

jest.mock(
  './common/showNotEnoughMarksAlert',
  () =>
    (...args: any[]) =>
      mockShowNotEnoughMarksAlert(...args),
);
jest.mock('./common/downloadCalibrationFile', () => jest.fn());
jest.mock('./common/Calibration', () => () => <div data-testid="calibration" />);
jest.mock('./common/Title', () => ({ title }: any) => <span>{title}</span>);

const correctedPoints = [
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 4],
];

jest.mock('./common/SolvePnP', () => ({ initialPoints, onBack, onNext, refPoints, renderPointIndicator }: any) => (
  <div data-testid="solve-pnp">
    {renderPointIndicator?.({ currentIndex: 1, onSelect: () => {} })}
    {JSON.stringify(refPoints)}
    <span data-testid="initial-points">{JSON.stringify(initialPoints ?? null)}</span>
    <button onClick={onBack} type="button">
      solve-back
    </button>
    <button onClick={() => onNext([[5]], [[6]], correctedPoints)} type="button">
      solve-next
    </button>
  </div>
));
jest.mock('./common/CheckPnP', () => ({ onBack, points }: any) => (
  <div data-testid="check-pnp">
    <span data-testid="check-points">{JSON.stringify(points)}</span>
    <button onClick={onBack} type="button">
      check-back
    </button>
  </div>
));
jest.mock('./common/Instruction', () => ({ buttons, title }: any) => (
  <div data-testid="instruction">
    <div data-testid="title">{title}</div>
    {buttons.map(({ label, onClick }: any) => (
      <button key={label} onClick={onClick} type="button">
        {label}
      </button>
    ))}
  </div>
));
// the real dialog runs process again when its parent re-renders; once is what the step relies on
jest.mock('./common/ProcessingDialog', () => ({ process }: any) => {
  useEffect(() => {
    process();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  return <div data-testid="processing" />;
});

import PromarkCalibration from './PromarkCalibration';

const t = i18n.lang.calibration;
const photo = new Blob(['photo']);
const layout = getTagCorners(220);
// image corners: the bed corners moved, so they can be told from the bed points
const allTags = layout.map(({ corners, id }) => ({ corners: corners.map(([x, y]) => [x + 1000, y]), id }));
const mockOnClose = jest.fn();

const renderDialog = () =>
  render(
    <PromarkCalibration
      currentData={{ d: [[0]], k: [[1]], rvec: [[0]], tvec: [[0]] } as any}
      device={{ model: 'fpm1', serial: 'serial' } as any}
      onClose={mockOnClose}
    />,
  );

/** Skip the pattern step, then engrave (or Skip it too) and wait until the automatic step has finished */
const runAutoStep = async (
  utils: ReturnType<typeof render>,
  { calls = 1, fromPaper = false, skipEngrave = false } = {},
) => {
  if (!fromPaper) {
    await act(async () => {
      fireEvent.click(utils.getByText(i18n.lang.global.skip));
    });
  }

  await act(async () => {
    fireEvent.click(utils.getByText(skipEngrave ? i18n.lang.global.skip : t.start_engrave));
  });
  await waitFor(() => expect(mockAutoPnPTags).toHaveBeenCalledTimes(calls));
  await waitFor(() => expect(utils.queryByTestId('processing')).not.toBeInTheDocument());
};

describe('PromarkCalibration automatic solve step', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockUpdateData.mockResolvedValue(true);
    mockLoadTagTask.mockResolvedValue(95);
    mockGetPicture.mockResolvedValue(photo);
    mockAutoPnPTags.mockResolvedValue({ rejected: 3, success: true, tags: allTags });
    mockSolvePnPCalculate.mockResolvedValue({ data: { rms: 1.2, rvec: [[1]], tvec: [[2]] }, success: true });
  });

  afterEach(() => jest.restoreAllMocks());

  test('engraves the tags, shoots one turned frame and solves with the 16 corners, with no drag screen', async () => {
    const utils = renderDialog();

    await runAutoStep(utils);

    expect(mockLoadTagTask).toHaveBeenCalledWith('fpm1', 220);
    // the task time lets Swiftray report the engraving's progress
    expect(mockDoPromarkCalibration).toHaveBeenCalledWith('lens', 95);
    expect(mockGetPicture).toHaveBeenCalledWith({ rotate180: true });
    expect(mockEndWebcam).toHaveBeenCalledTimes(1);
    expect(mockAutoPnPTags).toHaveBeenCalledWith(photo);
    expect(mockSolvePnPCalculate).toHaveBeenCalledWith(
      0,
      allTags.flatMap(({ corners }) => corners),
      layout.flatMap(({ corners }) => corners),
    );
    expect(utils.getByTestId('check-points')).toHaveTextContent(JSON.stringify(getTagOuterCorners(220)));
    expect(utils.queryByTestId('solve-pnp')).not.toBeInTheDocument();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  test('Skip at the paper step goes to the same automatic step without engraving', async () => {
    const utils = renderDialog();

    await runAutoStep(utils, { skipEngrave: true });

    expect(mockLoadTagTask).not.toHaveBeenCalled();
    expect(utils.getByTestId('check-pnp')).toBeInTheDocument();
  });

  test('Back from the check step returns to the paper step without shooting again', async () => {
    const utils = renderDialog();

    await runAutoStep(utils);
    fireEvent.click(utils.getByText('check-back'));

    expect(utils.getByTestId('title')).toHaveTextContent(t.put_paper_promark);
    expect(mockAutoPnPTags).toHaveBeenCalledTimes(1);
  });

  test('a missing tag rests on the paper step and offers the manual steps on the outer tag corners', async () => {
    mockAutoPnPTags.mockResolvedValue({ rejected: 3, success: true, tags: allTags.slice(1) });

    const utils = renderDialog();

    await runAutoStep(utils);

    expect(mockSolvePnPCalculate).not.toHaveBeenCalled();
    expect(utils.getByTestId('title')).toHaveTextContent(t.put_paper_promark);
    expect(mockShowNotEnoughMarksAlert).toHaveBeenCalledWith(expect.objectContaining({ found: 3, total: 4 }));

    act(() => mockShowNotEnoughMarksAlert.mock.calls[0][0].onManual());
    // the manual steps speak of the tag corners, not of the old dots
    expect(utils.getByTestId('title')).toHaveTextContent(t.promark_align_corners_title);
    fireEvent.click(utils.getByText(t.next));

    expect(utils.getByTestId('solve-pnp')).toHaveTextContent(JSON.stringify(getTagOuterCorners(220)));
    // the tag sheet stands beside the photo in place of the plain point indicator
    expect(utils.getByTestId('solve-pnp').querySelector('svg')).toBeInTheDocument();

    // the found tags start at their own outer corners (image points here are the bed points moved by 1000 in x)
    const initialPoints = JSON.parse(utils.getByTestId('initial-points').textContent!);

    getTagOuterCorners(220).forEach(([x, y], i) => {
      expect(initialPoints[i][0]).toBeCloseTo(x + 1000, 0);
      expect(initialPoints[i][1]).toBeCloseTo(y, 0);
    });

    // Next, then Back from the check step: the points come back as the user corrected them
    await act(async () => {
      fireEvent.click(utils.getByText('solve-next'));
    });
    fireEvent.click(utils.getByText('check-back'));
    expect(utils.getByTestId('initial-points')).toHaveTextContent(JSON.stringify(correctedPoints));

    // Back from the manual steps leads to the paper step, not to the automatic step
    fireEvent.click(utils.getByText('solve-back'));
    fireEvent.click(utils.getByText(t.back));
    expect(utils.getByTestId('title')).toHaveTextContent(t.put_paper_promark);
    expect(mockAutoPnPTags).toHaveBeenCalledTimes(1);
  });

  test('a repeated id asks for a fresh sheet', async () => {
    mockAutoPnPTags.mockResolvedValue({ rejected: 0, success: true, tags: [...allTags, allTags[0]] });

    const utils = renderDialog();

    await runAutoStep(utils);

    expect(mockPopUpError).toHaveBeenCalledWith({ message: t.auto_solve_pnp_duplicate_tags });
    expect(mockShowNotEnoughMarksAlert).not.toHaveBeenCalled();
    expect(utils.getByTestId('title')).toHaveTextContent(t.put_paper_promark);
  });

  test('a run after a failed one starts from its own photo and reaches the check step', async () => {
    mockAutoPnPTags.mockResolvedValueOnce({ rejected: 3, success: true, tags: allTags.slice(1) });

    const utils = renderDialog();

    await runAutoStep(utils);
    await runAutoStep(utils, { calls: 2, fromPaper: true });

    expect(mockGetPicture).toHaveBeenCalledTimes(2);
    expect(utils.getByTestId('check-pnp')).toBeInTheDocument();
  });

  test('closing the dialog while shooting sends nothing further', async () => {
    let finish: (blob: Blob) => void = () => {};

    mockGetPicture.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    const utils = renderDialog();

    await act(async () => {
      fireEvent.click(utils.getByText(i18n.lang.global.skip));
    });
    await act(async () => {
      fireEvent.click(utils.getByText(t.start_engrave));
    });
    await waitFor(() => expect(mockGetPicture).toHaveBeenCalled());
    utils.unmount();
    await act(async () => finish(photo));

    expect(mockEndWebcam).toHaveBeenCalledTimes(1);
    expect(mockAutoPnPTags).not.toHaveBeenCalled();
    expect(mockSolvePnPCalculate).not.toHaveBeenCalled();
  });

  test('never stays on the spinner when the step throws', async () => {
    mockAutoPnPTags.mockRejectedValue(new Error('socket closed'));

    const utils = renderDialog();

    await runAutoStep(utils);

    expect(mockPopUpError).toHaveBeenCalledWith({ message: t.failed_to_calibrate_with_pictures });
    expect(utils.getByTestId('title')).toHaveTextContent(t.put_paper_promark);
  });

  test('a failure after the dialog was closed shows no alert', async () => {
    let fail: (error: Error) => void = () => {};

    mockAutoPnPTags.mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );

    const utils = renderDialog();

    await act(async () => {
      fireEvent.click(utils.getByText(i18n.lang.global.skip));
    });
    await act(async () => {
      fireEvent.click(utils.getByText(t.start_engrave));
    });
    await waitFor(() => expect(mockAutoPnPTags).toHaveBeenCalled());
    utils.unmount();
    await act(async () => fail(new Error('timeout')));

    expect(mockPopUpError).not.toHaveBeenCalled();
  });
});
