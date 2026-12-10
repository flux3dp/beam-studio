import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import GoButton from './GoButton';

const popUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => popUp(...args),
}));

const alertConfigRead = jest.fn();
const write = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args) => alertConfigRead(...args),
  write: (...args) => write(...args),
}));

const showConfirmPromptDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showConfirmPromptDialog: (...args) => showConfirmPromptDialog(...args),
}));

const uploadFcode = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  uploadFcode: (...args) => uploadFcode(...args),
}));

const switchImageSymbolForAll = jest.fn();

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  switchImageSymbolForAll: (...args) => switchImageSymbolForAll(...args),
}));

jest.mock('@core/app/constants/tutorial-constants', () => ({
  SEND_FILE: 'SEND_FILE',
}));

const versionChecker = jest.fn();

jest.mock(
  '@core/helpers/version-checker',
  () =>
    (...args) =>
      versionChecker(...args),
);

const getNextStepRequirement = jest.fn();
const handleNextStep = jest.fn();

jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: (...args) => getNextStepRequirement(...args),
  handleNextStep: (...args) => handleNextStep(...args),
}));

const mockExecuteFirmwareUpdate = jest.fn();

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({
  executeFirmwareUpdate: (...args) => mockExecuteFirmwareUpdate(...args),
}));

const getCurrentDrawing = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({
      Canvas: {
        getCurrentDrawing: (...args) => getCurrentDrawing(...args),
      },
    }),
}));

jest.mock('@core/app/contexts/CanvasContext', () => ({
  CanvasContext: React.createContext(null),
}));

const mockCheckOldFirmware = jest.fn();

jest.mock(
  '@core/helpers/device/checkOldFirmware',
  () =>
    (...args) =>
      mockCheckOldFirmware(...args),
);

const mockCheckDeviceStatus = jest.fn();

jest.mock(
  '@core/helpers/check-device-status',
  () =>
    (...args) =>
      mockCheckDeviceStatus(...args),
);

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args) =>
      mockGetDevice(...args),
);

const mockSetStatus = jest.fn();
const mockHandleFinish = jest.fn();
const mockSetExportFn = jest.fn();
const mockSetDevice = jest.fn();

jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({
  handleFinish: (...args) => mockHandleFinish(...args),
  setExportFn: (...args) => mockSetExportFn(...args),
  setStatus: (...args) => mockSetStatus(...args),
}));

jest.mock('@core/helpers/device/background', () => ({
  setDevice: (...args) => mockSetDevice(...args),
}));

const mockShortcutsOn = jest.fn();

jest.mock('@core/helpers/shortcuts', () => ({
  __esModule: true,
  default: { on: (...args) => mockShortcutsOn(...args) },
}));

const mockHandleExportClick = jest.fn();

jest.mock('@core/app/actions/beambox/export/GoButton/handleExportClick', () => ({
  handleExportClick: (...args) => mockHandleExportClick(...args),
}));

const pressF2 = (): void => {
  const [[keys, handler]] = mockShortcutsOn.mock.calls;

  expect(keys).toEqual(['F2']);
  act(() => handler());
};

const renderGoButton = (hasDiscoverdMachine: boolean) =>
  render(
    <CanvasContext value={{ selectedDevice: null } as any}>
      <GoButton hasDiscoverdMachine={hasDiscoverdMachine} />
    </CanvasContext>,
  );

describe('test GoButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockShortcutsOn.mockReturnValue(() => {});
    useCanvasStore.setState({ mode: CanvasMode.Draw });
  });

  test('should render correctly', () => {
    const mockExport = jest.fn();
    const mockDevice = { uuid: 'mock-device' };

    mockHandleExportClick.mockReturnValue(mockExport);

    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: mockDevice } as any}>
        <GoButton hasDiscoverdMachine={false} />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();
    expect(mockSetExportFn).toHaveBeenCalledTimes(1);
    expect(mockSetDevice).toHaveBeenCalledTimes(1);
    expect(mockSetDevice).toHaveBeenCalledWith(mockDevice);

    // Without a discovered machine the button is unavailable, says why, and ignores clicks and F2
    const button = getByRole('button', { name: 'Go' });

    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toHaveAttribute('title');
    expect(button).toHaveAccessibleDescription('No machine found. Check the connection or open "Add Machine…".');
    fireEvent.click(button);
    pressF2();
    expect(mockExport).not.toHaveBeenCalled();
  });

  test('click when a machine is discovered', () => {
    const mockExport = jest.fn();

    mockHandleExportClick.mockReturnValue(mockExport);

    const { getByRole } = renderGoButton(true);
    const button = getByRole('button', { name: 'Go' });

    expect(button).toHaveAttribute('title', 'Go (F2)');
    // the visible label (shown from 1024 px by CSS) sits inside the button, without the shortcut
    expect(button).toHaveTextContent(/^Go$/);
    expect(button).not.toHaveAttribute('aria-disabled');
    expect(button).not.toHaveAttribute('aria-describedby');
    fireEvent.click(button);
    expect(mockExport).toHaveBeenCalledTimes(1);
    expect(mockExport).toHaveBeenCalledWith();
  });

  test('shows ongoing preparation until cleanup, then restores the current disabled reason', () => {
    const { getByRole } = renderGoButton(false);
    const button = getByRole('button', { name: 'Go' });

    act(() => usePreparingJob.setState(true));
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button.querySelector('.spinner')).toBeInTheDocument();
    expect(button).toHaveTextContent(/^Go$/);
    act(() => usePreparingJob.setState(false));
    expect(button).toHaveAttribute('aria-busy', 'false');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button.querySelector('.spinner')).not.toBeInTheDocument();
  });

  test('F2 when a machine is discovered', () => {
    const mockExport = jest.fn();

    mockHandleExportClick.mockReturnValue(mockExport);
    renderGoButton(true);
    pressF2();
    expect(mockExport).toHaveBeenCalledTimes(1);
  });

  test.each([
    [CanvasMode.PathPreview, true, 'Exit Path Preview to prepare the job file.'],
    [CanvasMode.CurveEngraving, true, 'Exit Curve Engraving Mode to prepare the job file.'],
    [CanvasMode.AutoFocus, true, 'Exit Autofocus Mode to prepare the job file.'],
    // the mode is the reason when there is also no machine
    [CanvasMode.PathPreview, false, 'Exit Path Preview to prepare the job file.'],
  ])('unavailable in mode %s (machine found: %s)', (mode, hasMachine, reason) => {
    const mockExport = jest.fn();
    const onTopBarClick = jest.fn();

    mockHandleExportClick.mockReturnValue(mockExport);
    useCanvasStore.setState({ mode });

    const { getByRole } = render(
      <div onClick={onTopBarClick}>
        <CanvasContext value={{ selectedDevice: null } as any}>
          <GoButton hasDiscoverdMachine={hasMachine} />
        </CanvasContext>
      </div>,
    );
    const button = getByRole('button', { name: 'Go' });

    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(reason);
    fireEvent.click(button);
    pressF2();
    expect(mockExport).not.toHaveBeenCalled();
    // the tap does not reach the top bar
    expect(onTopBarClick).not.toHaveBeenCalled();
  });

  test('F2 follows the button when it becomes unavailable and available again', () => {
    const mockExport = jest.fn();

    mockHandleExportClick.mockReturnValue(mockExport);
    renderGoButton(true);
    act(() => useCanvasStore.setState({ mode: CanvasMode.PathPreview }));
    pressF2();
    expect(mockExport).not.toHaveBeenCalled();
    act(() => useCanvasStore.setState({ mode: CanvasMode.Draw }));
    pressF2();
    expect(mockExport).toHaveBeenCalledTimes(1);
  });

  test('the tooltip shows the action and the reason when the unavailable button is tapped', async () => {
    mockHandleExportClick.mockReturnValue(jest.fn());

    const { findByRole, getByRole } = renderGoButton(false);

    fireEvent.click(getByRole('button', { name: 'Go' }));

    const tooltip = await findByRole('tooltip');

    expect(tooltip).toHaveTextContent('GoNo machine found. Check the connection or open "Add Machine…".');
  });

  test('the tooltip stays open through a real tap or click, which focuses the button before it clicks', async () => {
    mockHandleExportClick.mockReturnValue(jest.fn());

    const { findByRole, getByRole } = renderGoButton(false);
    const button = getByRole('button', { name: 'Go' });

    // what a browser sends for one press: the pointer goes down, the button takes focus, then the click
    fireEvent.mouseDown(button);
    act(() => button.focus());
    fireEvent.mouseUp(button);
    fireEvent.click(button);

    const tooltip = await findByRole('tooltip');

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    expect(tooltip).toBeInTheDocument();
    expect(tooltip.closest('.ant-tooltip')).not.toHaveClass('ant-tooltip-hidden');
  });

  test('the Promark button export is not gated by the top-bar state', () => {
    const mockExport = jest.fn();

    mockHandleExportClick.mockReturnValue(mockExport);
    useCanvasStore.setState({ mode: CanvasMode.PathPreview });
    renderGoButton(false);

    // the hardware button gets the plain (unthrottled, ungated) export, as before
    expect(mockSetExportFn).toHaveBeenCalledWith(mockExport);
  });
});
