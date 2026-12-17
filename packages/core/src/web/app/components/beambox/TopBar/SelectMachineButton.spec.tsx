import React, { act } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import shortcuts from '@core/helpers/shortcuts';

const mockGetIsPreviewMode = jest.fn();
const mockGetIsStarting = jest.fn();
const mockEndPreviewMode = jest.fn();

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  end: () => mockEndPreviewMode(),
  get isPreviewMode() {
    return mockGetIsPreviewMode();
  },
  get isStarting() {
    return mockGetIsStarting();
  },
}));

const mockJobHistory = jest.fn();

jest.mock('@core/app/components/JobHistory/open', () => ({
  openJobHistory: (...args: unknown[]) => mockJobHistory(...args),
}));

const mockDashboard = jest.fn();
const mockMachineInfo = jest.fn();

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({
  DASHBOARD: (...args) => mockDashboard(...args),
  MACHINE_INFO: (...args) => mockMachineInfo(...args),
}));

const mockShowMachineChecklistForDevice = jest.fn();

jest.mock('@core/app/components/dialogs/MachineChecklist/showMachineChecklist', () => ({
  showMachineChecklistForDevice: (...args) => mockShowMachineChecklistForDevice(...args),
}));

const mockShowMaintenanceChecklist = jest.fn();

jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({
  showMaintenanceChecklist: (...args) => mockShowMaintenanceChecklist(...args),
}));

const mockUseHasOverdueEssential = jest.fn();

jest.mock('@core/helpers/maintenance/useHasOverdueEssential', () => ({
  useHasOverdueEssential: (...args) => mockUseHasOverdueEssential(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 'info' },
}));

const mockGetMouseMode = jest.fn();
const mockSetMouseMode = jest.fn();

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  getMouseMode: () => mockGetMouseMode(),
  setMouseMode: (mode: string) => mockSetMouseMode(mode),
}));

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args) =>
      mockGetDevice(...args),
);

const mockUseDeviceList = jest.fn();

jest.mock('@core/helpers/hooks/useDeviceList', () => ({
  useDeviceList: (...args) => mockUseDeviceList(...args),
}));

import SelectMachineButton, { OFFLINE_AFTER_DROP_MS, OFFLINE_AFTER_MS } from './SelectMachineButton';

describe('test SelectMachineButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseDeviceList.mockReturnValue([]);
    mockUseHasOverdueEssential.mockReturnValue(false);
    useScreenStore.setState({ isMobile: false });
    useCanvasStore.getState().setMode(CanvasMode.Draw);
    mockGetIsPreviewMode.mockReturnValue(false);
    mockGetIsStarting.mockReturnValue(false);
    mockGetMouseMode.mockReturnValue('select');
    useCameraPreviewStore.setState({ isPreviewMode: false, isStarting: false });
    useCanvasStore.setState({ mouseMode: 'select' });
    mockGetDevice.mockResolvedValue({
      device: {
        uuid: '1234',
      },
    });
  });

  test('should render correctly', () => {
    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();
    fireEvent.click(getByRole('button', { name: 'Select a machine' }));
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
  });

  test('mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();

    // the text is hidden on mobile, so the button carries the name itself
    const button = getByRole('button', { name: 'Select a machine' });

    expect(button).toHaveAttribute('title', 'Choose the machine to work with');
    fireEvent.click(button);
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
  });

  test('with device', () => {
    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: { model: 'fbm1', name: 'device name' } } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();

    const button = getByRole('button', { name: 'device name' });

    expect(button).toHaveAttribute('title', 'Current machine: device name (click to switch)');
    fireEvent.click(button);
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
  });

  test('when in pre preview mode', async () => {
    mockGetMouseMode.mockReturnValue('pre_preview');

    render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    await act(() => fireEvent.click(screen.getByRole('button', { name: 'Select a machine' })));
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
  });

  test('when is preview mode', async () => {
    mockGetIsPreviewMode.mockReturnValue(true);

    const { container } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();
    await act(() => fireEvent.click(screen.getByRole('button', { name: 'Select a machine' })));
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
  });

  describe('status of the selected machine', () => {
    const selectedDevice = { model: 'fbm1', name: 'device name', serial: 'S1', uuid: 'uuid-1' };
    const renderButton = () =>
      render(
        <CanvasContext value={{ selectedDevice } as any}>
          <SelectMachineButton />
        </CanvasContext>,
      );

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('subscribes to the shared device list with status in the signature and no filter', () => {
      renderButton();

      expect(mockUseDeviceList).toHaveBeenCalledWith('select-machine-button', { signature: expect.any(Function) });

      const [, { signature }] = mockUseDeviceList.mock.calls[0];

      expect(signature({ ...selectedDevice, st_id: 16, st_prog: 0.5 })).toContain('16');
      expect(signature({ ...selectedDevice, st_id: 16, st_prog: 0.5 })).toContain('0.5');
    });

    test('no device selected: no dot', () => {
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: 0 }]);

      const { queryByTestId } = render(
        <CanvasContext value={{ selectedDevice: null } as any}>
          <SelectMachineButton />
        </CanvasContext>,
      );

      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS * 2));
      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();
    });

    test('discovered and idle: green dot and status in the labels', () => {
      mockUseDeviceList.mockReturnValue([
        { name: 'other', serial: 'S2', st_id: 16, uuid: 'uuid-2' },
        { ...selectedDevice, st_id: 0 },
      ]);

      const { getByRole, getByTestId, queryByTestId } = renderButton();
      const button = getByRole('button', { name: 'device name · Ready' });

      // fbm1 is a known model, so its label follows the status
      // a discovered machine in normal drawing: the click opens the machine menu
      expect(button).toHaveAttribute('title', 'Current machine: device name · Ready · beamo (open machine menu)');
      expect(getByTestId('machine-status-dot')).toHaveClass('dot', 'green');
      expect(getByTestId('select-machine')).toHaveTextContent(/^device name$/);
      expect(getByTestId('select-machine')).not.toHaveClass('dimmed');
      expect(queryByTestId('machine-progress')).not.toBeInTheDocument();
    });

    test('unknown status falls back to the grey dot and the UNKNOWN text', () => {
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: 12345 }]);

      const { getByRole, getByTestId } = renderButton();

      expect(getByRole('button', { name: 'device name · Unknown' })).toBeInTheDocument();
      expect(getByTestId('machine-status-dot')).toHaveClass('dot', 'grey');
    });

    test.each([
      [0, 'green', 'Ready'],
      [64, 'orange', 'Completed'],
      [128, 'orange', 'Aborted'],
      [256, 'red', 'Alarm'],
      [-10, 'orange', 'In use (preview / calibration)'],
      [516, 'blue', 'Reconnecting'],
      [999, 'grey', 'Unknown'],
    ])('status %p: %s dot and "%s"', (stId, color, text) => {
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: stId }]);

      const { getByRole, getByTestId } = renderButton();

      expect(getByRole('button', { name: `device name · ${text}` })).toBeInTheDocument();
      expect(getByTestId('machine-status-dot')).toHaveClass('dot', color);
    });

    test('running: shows the whole percentage after the name', () => {
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: 16, st_prog: 0.429 }]);

      const { getByRole, getByTestId } = renderButton();

      expect(getByRole('button', { name: 'device name · Working' })).toBeInTheDocument();
      expect(getByTestId('machine-status-dot')).toHaveClass('blue');
      expect(getByTestId('select-machine')).toHaveTextContent(/^device name$/);
      expect(getByTestId('machine-progress')).toHaveTextContent('42%');
    });

    test('running: the percentage describes the button, with model and address after it', () => {
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, ipaddr: '192.0.2.10', st_id: 16, st_prog: 0.42 }]);

      const { getByRole, getByTestId } = renderButton();
      const button = getByRole('button', { name: 'device name · Working' });
      const progress = getByTestId('machine-progress');

      expect(progress.id).toBeTruthy();
      expect(button.getAttribute('aria-describedby')?.split(' ')[0]).toBe(progress.id);
      expect(button).toHaveAccessibleDescription('42% beamo · 192.0.2.10');
      expect(button).not.toHaveAttribute('aria-description');
    });

    test('not running: no aria-describedby', () => {
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: 0 }]);

      const { getByRole } = renderButton();

      expect(getByRole('button', { name: 'device name · Ready' })).not.toHaveAttribute('aria-describedby');
    });

    test('mobile: dot without percentage', () => {
      useScreenStore.setState({ isMobile: true });
      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: 16, st_prog: 0.42 }]);

      const { getByTestId, queryByTestId } = renderButton();

      expect(getByTestId('machine-status-dot')).toHaveClass('blue');
      expect(queryByTestId('machine-progress')).not.toBeInTheDocument();
    });

    test('absent: unknown at first, offline after 15 s, back when it reappears', () => {
      const { getByRole, getByTestId, queryByTestId, rerender } = renderButton();

      // no flash of "offline" on page load
      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();
      expect(getByRole('button', { name: 'device name' })).toHaveAttribute(
        'title',
        'Current machine: device name (click to switch)',
      );

      act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS - 1));
      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();

      act(() => jest.advanceTimersByTime(1));

      const offlineLabel = "device name · Can't find this machine. Click to choose another.";

      expect(getByTestId('machine-status-dot')).toHaveClass('dot', 'offline');
      expect(getByTestId('select-machine')).toHaveClass('dimmed');
      expect(getByRole('button', { name: offlineLabel })).toHaveAttribute('title', offlineLabel);

      mockUseDeviceList.mockReturnValue([{ ...selectedDevice, st_id: 0 }]);
      rerender(
        <CanvasContext value={{ selectedDevice } as any}>
          <SelectMachineButton />
        </CanvasContext>,
      );
      expect(getByTestId('machine-status-dot')).toHaveClass('green');
      expect(getByTestId('select-machine')).not.toHaveClass('dimmed');

      // discovery has already waited 15 s before dropping a machine it had listed, so the wait is now the short one
      mockUseDeviceList.mockReturnValue([]);
      rerender(
        <CanvasContext value={{ selectedDevice } as any}>
          <SelectMachineButton />
        </CanvasContext>,
      );
      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(OFFLINE_AFTER_DROP_MS - 1));
      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(1));
      expect(getByTestId('machine-status-dot')).toHaveClass('offline');
    });

    test('a new selection starts unknown again', () => {
      const { queryByTestId, rerender } = renderButton();

      act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS));
      expect(queryByTestId('machine-status-dot')).toHaveClass('offline');

      rerender(
        <CanvasContext value={{ selectedDevice: { ...selectedDevice, name: 'other', uuid: 'uuid-2' } } as any}>
          <SelectMachineButton />
        </CanvasContext>,
      );
      expect(queryByTestId('machine-status-dot')).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS));
      expect(queryByTestId('machine-status-dot')).toHaveClass('offline');
    });

    describe('model and address in the tooltip', () => {
      const liveDevice = { ...selectedDevice, ipaddr: '192.0.2.10', model: 'fbm2', name: 'beamo II (Test)', st_id: 0 };

      // Curve measuring still opens the picker directly.
      beforeEach(() => {
        useCanvasStore.getState().setMode(CanvasMode.CurveEngraving);
      });

      test('live machine: model then IP in the title and the description', () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: 'device name · Ready' });

        expect(button).toHaveAttribute(
          'title',
          'Current machine: device name · Ready · beamo II · 192.0.2.10 (click to switch)',
        );
        expect(button).toHaveAttribute('aria-description', 'beamo II · 192.0.2.10');
      });

      test('USB address shows USB', () => {
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, ipaddr: '10.55.0.1' }]);

        const { getByRole } = renderButton();

        expect(getByRole('button', { name: 'device name · Ready' })).toHaveAttribute(
          'title',
          'Current machine: device name · Ready · beamo II · USB (click to switch)',
        );
      });

      test('unknown model is omitted, no beamo fallback', () => {
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, model: 'unknown-model' }]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: 'device name · Ready' });

        expect(button).toHaveAttribute('title', 'Current machine: device name · Ready · 192.0.2.10 (click to switch)');
        expect(button).toHaveAttribute('aria-description', '192.0.2.10');
      });

      test('no model and no address: no description', () => {
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, ipaddr: '', model: 'unknown-model' }]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: 'device name · Ready' });

        expect(button).toHaveAttribute('title', 'Current machine: device name · Ready (click to switch)');
        expect(button).not.toHaveAttribute('aria-description');
      });

      test('an IP change between discovery updates updates the title', () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole, rerender } = renderButton();

        mockUseDeviceList.mockReturnValue([{ ...liveDevice, ipaddr: '192.0.2.11' }]);
        rerender(
          <CanvasContext value={{ selectedDevice } as any}>
            <SelectMachineButton />
          </CanvasContext>,
        );
        expect(getByRole('button', { name: 'device name · Ready' }).getAttribute('title')).toContain('192.0.2.11');

        const [, { signature }] = mockUseDeviceList.mock.calls[0];

        expect(signature(liveDevice)).not.toBe(signature({ ...liveDevice, ipaddr: '192.0.2.11' }));
        expect(signature(liveDevice)).not.toBe(signature({ ...liveDevice, model: 'fbm1' }));
      });

      test('offline: no model or IP', () => {
        const { getByRole } = render(
          <CanvasContext value={{ selectedDevice: { ...selectedDevice, ipaddr: '192.0.2.10' } } as any}>
            <SelectMachineButton />
          </CanvasContext>,
        );

        act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS));

        const button = getByRole('button', { name: "device name · Can't find this machine. Click to choose another." });

        expect(button.getAttribute('title')).not.toContain('192.0.2.10');
        expect(button).not.toHaveAttribute('aria-description');
      });
    });

    describe('machine menu', () => {
      const liveDevice = { ...selectedDevice, ipaddr: '192.0.2.10', model: 'fbm2', name: 'device name', st_id: 0 };
      const menuButtonName = 'device name · Ready';

      beforeEach(() => {
        useGlobalPreferenceStore.setState({ 'auto-full-area-preview': false });
      });

      test.each(['fbm2', 'fbb2', 'fhx2rf'])('uses the shared auto photo preference on live %s', async (model) => {
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, model }]);

        const { getByRole, rerender } = renderButton();
        const button = getByRole('button', { name: menuButtonName });
        const row = () => getByRole('menuitemcheckbox', { name: 'Auto Full-Area Preview' });
        const refresh = () =>
          rerender(
            <CanvasContext value={{ selectedDevice } as React.ContextType<typeof CanvasContext>}>
              <SelectMachineButton />
            </CanvasContext>,
          );

        fireEvent.click(button);
        expect(row()).toHaveAttribute('aria-checked', 'false');
        expect(row()).toHaveAccessibleDescription(/beamo II head moves/);
        expect(row().querySelector('[data-icon="auto-photo"]')).toHaveAttribute('aria-hidden');

        await act(async () => {
          fireEvent.click(row());
        });
        expect(useGlobalPreferenceStore.getState()['auto-full-area-preview']).toBe(true);
        expect(button).toHaveAttribute('aria-expanded', 'true');
        refresh();
        expect(row()).toHaveAttribute('aria-checked', 'true');

        await act(async () => {
          fireEvent.keyDown(row(), { key: ' ' });
        });
        expect(useGlobalPreferenceStore.getState()['auto-full-area-preview']).toBe(false);

        await act(async () => {
          fireEvent.keyDown(row(), { key: 'Enter', keyCode: 13, which: 13 });
        });
        expect(useGlobalPreferenceStore.getState()['auto-full-area-preview']).toBe(true);
        useGlobalPreferenceStore.setState({ 'auto-full-area-preview': false });
        refresh();
        expect(row()).toHaveAttribute('aria-checked', 'false');
        expect(mockGetDevice).not.toHaveBeenCalled();
      });

      test('omits auto photo on unsupported models and ignores a stale click during preview startup', async () => {
        mockUseDeviceList.mockReturnValue([selectedDevice]);

        const { getByRole, queryByRole, unmount } = renderButton();

        fireEvent.click(getByRole('button'));
        expect(getByRole('menu')).toBeInTheDocument();
        expect(queryByRole('menuitemcheckbox')).toBeNull();
        unmount();
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const next = renderButton();

        fireEvent.click(next.getByRole('button', { name: menuButtonName }));
        mockGetIsStarting.mockReturnValue(true);
        await act(async () => {
          fireEvent.click(next.getByRole('menuitemcheckbox'));
        });
        expect(useGlobalPreferenceStore.getState()['auto-full-area-preview']).toBe(false);
      });

      test.each([CanvasMode.Draw, CanvasMode.PathPreview])('live machine menu in mode %s', async (mode) => {
        useCanvasStore.getState().setMode(mode);
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: menuButtonName });

        expect(button).toHaveAttribute(
          'title',
          'Current machine: device name · Ready · beamo II · 192.0.2.10 (open machine menu)',
        );
        expect(button).toHaveAttribute('aria-haspopup', 'menu');
        expect(button).toHaveAttribute('aria-expanded', 'false');

        await act(async () => {
          fireEvent.click(button);
        });

        expect(mockGetDevice).not.toHaveBeenCalled();
        expect(button).toHaveAttribute('aria-expanded', 'true');

        const items = Array.from(document.body.querySelectorAll('[role="menuitem"]')).map((el) => el.textContent);

        expect(items).toEqual([
          'Dashboard',
          'Job history',
          'Machine Info',
          'Maintenance Checklist',
          'Machine Checklist',
          'Machine list',
          'Select a machine',
        ]);
        expect(document.body.querySelector('[data-testid="maintenance-overdue"]')).not.toBeInTheDocument();

        // every item leads with its own icon, hidden from the item's name
        const icons = Array.from(document.body.querySelectorAll('[role="menuitem"]')).map((el) =>
          el.querySelector('[data-icon]'),
        );

        expect(icons.map((icon) => icon?.getAttribute('data-icon'))).toEqual([
          'dashboard',
          'job-history',
          'machine-info',
          'maintenance-checklist',
          'machine-checklist',
          'machine-list',
          'select-machine',
        ]);
        icons.forEach((icon) => {
          expect(icon).toHaveAttribute('aria-hidden');
          expect(icon).toHaveClass('item-icon');
        });
        expect(document.body.querySelector('[data-testid="machine-menu-summary"]')).toHaveTextContent(
          'device nameReady',
        );
        // the live machine's silhouette heads the menu; the bar keeps its plain glyph
        expect(document.body.querySelector('[data-testid="machine-menu-summary"] [data-model="fbm2"]')).toHaveAttribute(
          'aria-hidden',
        );
        expect(button.querySelector('[data-model]')).toBeNull();
      });

      test('Escape closes the machine menu before leaving Preview and returns focus', async () => {
        useCanvasStore.getState().setMode(CanvasMode.PathPreview);
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: menuButtonName });
        const exit = jest.fn();
        const unsubscribe = shortcuts.on(['Escape'], exit);

        try {
          await act(async () => {
            fireEvent.keyDown(button, { key: 'ArrowDown' });
            fireEvent.keyUp(button, { key: 'ArrowDown' });
          });
          await act(async () => jest.advanceTimersByTimeAsync(50));
          expect(getByRole('menuitem', { name: 'Dashboard' })).toHaveFocus();
          fireEvent.keyDown(window, { key: 'Escape', keyCode: 27 });
          fireEvent.keyUp(window, { key: 'Escape', keyCode: 27 });
          expect(button).toHaveAttribute('aria-expanded', 'false');
          expect(button).toHaveFocus();
          expect(exit).not.toHaveBeenCalled();
          fireEvent.keyDown(window, { key: 'Escape', keyCode: 27 });
          fireEvent.keyUp(window, { key: 'Escape', keyCode: 27 });
          expect(exit).toHaveBeenCalledTimes(1);
        } finally {
          unsubscribe();
        }
      });

      test('Preview keeps the machine menu available and a cancelled picker preserves the current job', async () => {
        useCanvasStore.getState().setMode(CanvasMode.PathPreview);
        mockUseDeviceList.mockReturnValue([liveDevice]);
        mockGetDevice.mockResolvedValueOnce({ device: null });

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: menuButtonName });

        fireEvent.click(button);
        await act(async () => {
          fireEvent.click(getByRole('menuitem', { name: 'Machine Info' }));
        });
        expect(mockMachineInfo).toHaveBeenCalledWith(liveDevice);
        fireEvent.click(button);
        await act(async () => {
          fireEvent.click(getByRole('menuitem', { name: 'Select a machine' }));
        });
        expect(mockGetDevice).toHaveBeenCalledWith(true);
        expect(useCanvasStore.getState().mode).toBe(CanvasMode.PathPreview);
      });

      test('a job that starts after the menu opens keeps the connection and canvas', async () => {
        useCanvasStore.getState().setMode(CanvasMode.PathPreview);
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: menuButtonName });

        fireEvent.click(button);
        await withCanvasLocked(async () => {
          fireEvent.click(getByRole('menuitem', { name: 'Dashboard' }));
          await act(async () => {
            fireEvent.click(button);
          });
          fireEvent.click(getByRole('menuitem', { name: 'Select a machine' }));
        });
        expect(mockDashboard).not.toHaveBeenCalled();
        expect(mockGetDevice).not.toHaveBeenCalled();
        expect(mockOpenMessage).toHaveBeenCalledTimes(2);
        expect(useCanvasStore.getState().mode).toBe(CanvasMode.PathPreview);
      });

      test('a model without a drawing: the summary shows the name alone', async () => {
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, model: 'flv1' }]);

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });

        const summary = screen.getByTestId('machine-menu-summary');

        expect(summary).toHaveTextContent('device nameReady');
        expect(summary.querySelector('[data-model]')).toBeNull();
        expect(summary.querySelector('[data-model-generic]')).toBeNull();
      });

      test('working: the description and the summary lead with the percentage', async () => {
        useScreenStore.setState({ isMobile: true });
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, st_id: 16, st_prog: 0.42 }]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: 'device name · Working' });

        expect(button.getAttribute('aria-description')).toMatch(/^42% · /);
        expect(button).toHaveAttribute(
          'title',
          'Current machine: device name · Working · 42% · beamo II · 192.0.2.10 (open machine menu)',
        );

        await act(async () => {
          fireEvent.click(button);
        });
        expect(document.body.querySelector('[data-testid="machine-menu-summary"]')).toHaveTextContent('Working · 42%');
      });

      test.each([
        ['dashboard', 'Dashboard', mockDashboard],
        ['machine info', 'Machine Info', mockMachineInfo],
        ['machine checklist', 'Machine Checklist', mockShowMachineChecklistForDevice],
      ])('%s runs the Machines menu action for the live device', async (_, label, action) => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });

        const item = getByRole('menuitem', { name: label });

        await act(async () => {
          fireEvent.click(item);
        });
        expect(action).toHaveBeenCalledTimes(1);
        expect(action).toHaveBeenCalledWith(liveDevice);
        expect(mockGetDevice).not.toHaveBeenCalled();
        expect(getByRole('button', { name: menuButtonName })).toHaveAttribute('aria-expanded', 'false');
      });

      test('opens job history filtered to the live machine without connecting', async () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });
        await act(async () => {
          fireEvent.click(getByRole('menuitem', { name: 'Job history' }));
        });
        expect(mockJobHistory).toHaveBeenCalledWith({ machine: liveDevice });
        expect(mockGetDevice).not.toHaveBeenCalled();
      });

      test('Maintenance Checklist opens the checklist on the live machine', async () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });

        const item = getByRole('menuitem', { name: 'Maintenance Checklist' });

        await act(async () => {
          fireEvent.click(item);
        });
        // keyed like the Machines menu and the checklist's own records: serial first
        expect(mockShowMaintenanceChecklist).toHaveBeenCalledTimes(1);
        expect(mockShowMaintenanceChecklist).toHaveBeenCalledWith('S1');
        expect(mockGetDevice).not.toHaveBeenCalled();
      });

      test('a second item is ignored until the first action resolves', async () => {
        let resolveDashboard: () => void;

        mockDashboard.mockReturnValue(new Promise<void>((resolve) => (resolveDashboard = resolve)));
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();
        const clickItem = async (label: string) => {
          await act(async () => {
            fireEvent.click(getByRole('button', { name: menuButtonName }));
          });

          const item = getByRole('menuitem', { name: label });

          await act(async () => {
            fireEvent.click(item);
          });
        };

        await clickItem('Dashboard');
        await clickItem('Machine Info');
        expect(mockDashboard).toHaveBeenCalledTimes(1);
        expect(mockMachineInfo).not.toHaveBeenCalled();

        await act(async () => resolveDashboard());
        await clickItem('Machine Info');
        expect(mockMachineInfo).toHaveBeenCalledTimes(1);
      });

      test('Select a machine opens the picker', async () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });

        const item = getByRole('menuitem', { name: 'Select a machine' });

        await act(async () => {
          fireEvent.click(item);
        });
        expect(mockGetDevice).toHaveBeenCalledWith(true);
        expect(mockDashboard).not.toHaveBeenCalled();
      });

      test.each([
        ['camera preview', () => mockGetIsPreviewMode.mockReturnValue(true)],
        ['preview starting', () => mockGetIsStarting.mockReturnValue(true)],
        [
          'pre_preview',
          () => {
            mockGetMouseMode.mockReturnValue('pre_preview');
            useCanvasStore.setState({ mouseMode: 'pre_preview' });
          },
        ],
        ['another canvas mode', () => useCanvasStore.getState().setMode(CanvasMode.CurveEngraving)],
      ])('%s: the click opens the picker, no menu', async (_, setUp) => {
        mockUseDeviceList.mockReturnValue([liveDevice]);
        setUp();

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });
        expect(mockGetDevice).toHaveBeenCalledWith(true);
        expect(document.body.querySelector('[role="menuitem"]')).not.toBeInTheDocument();
      });

      test('offline machine: the click opens the picker', async () => {
        const { getByRole } = renderButton();

        act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS));

        const button = getByRole('button', { name: "device name · Can't find this machine. Click to choose another." });

        expect(button).not.toHaveAttribute('aria-haspopup');
        await act(async () => {
          fireEvent.click(button);
        });
        expect(mockGetDevice).toHaveBeenCalledWith(true);
        expect(document.body.querySelector('[role="menuitem"]')).not.toBeInTheDocument();
      });

      test('the menu closes without acting when the machine disappears', async () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole, rerender } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: menuButtonName }));
        });
        expect(getByRole('button', { name: menuButtonName })).toHaveAttribute('aria-expanded', 'true');

        mockUseDeviceList.mockReturnValue([]);
        rerender(
          <CanvasContext value={{ selectedDevice } as any}>
            <SelectMachineButton />
          </CanvasContext>,
        );
        expect(getByRole('button', { name: 'device name' })).not.toHaveAttribute('aria-expanded', 'true');
        expect(mockDashboard).not.toHaveBeenCalled();
        expect(mockGetDevice).not.toHaveBeenCalled();
      });

      test('ArrowDown opens the menu without activating anything', async () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: menuButtonName });

        await act(async () => {
          fireEvent.keyDown(button, { key: 'ArrowDown' });
        });
        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(mockDashboard).not.toHaveBeenCalled();
        expect(mockGetDevice).not.toHaveBeenCalled();
      });
    });

    describe('overdue maintenance', () => {
      const liveDevice = { ...selectedDevice, ipaddr: '192.0.2.10', model: 'fbm2', st_id: 0 };

      beforeEach(() => {
        mockUseHasOverdueEssential.mockReturnValue(true);
      });

      test('follows the selected machine', () => {
        renderButton();

        expect(mockUseHasOverdueEssential).toHaveBeenCalledWith(selectedDevice);
      });

      test('nothing overdue: no badge and no description of it', () => {
        mockUseHasOverdueEssential.mockReturnValue(false);
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole, queryByTestId } = renderButton();
        const button = getByRole('button', { name: 'device name · Ready' });

        expect(queryByTestId('maintenance-overdue-badge')).not.toBeInTheDocument();
        expect(button).toHaveAccessibleDescription('beamo II · 192.0.2.10');
        expect(button.getAttribute('title')).not.toContain('Maintenance overdue');
      });

      test('a badge on the button, said in its description and its tooltip', () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole, getByTestId } = renderButton();
        const button = getByRole('button', { name: 'device name · Ready' });

        expect(getByTestId('maintenance-overdue-badge')).toHaveAttribute('aria-hidden');
        expect(button).toHaveAccessibleDescription('beamo II · 192.0.2.10 · Maintenance overdue');
        expect(button).toHaveAttribute(
          'title',
          'Current machine: device name · Ready · beamo II · 192.0.2.10 (open machine menu)\nMaintenance overdue',
        );
      });

      test('while working, the hidden description carries it after the percentage', () => {
        mockUseDeviceList.mockReturnValue([{ ...liveDevice, st_id: 16, st_prog: 0.42 }]);

        const { getByRole } = renderButton();
        const button = getByRole('button', { name: 'device name · Working' });

        expect(button).toHaveAccessibleDescription('42% beamo II · 192.0.2.10 Maintenance overdue');
        expect(button).not.toHaveAttribute('aria-description');
      });

      test('the menu item carries the same mark', async () => {
        mockUseDeviceList.mockReturnValue([liveDevice]);

        const { getByRole } = renderButton();

        await act(async () => {
          fireEvent.click(getByRole('button', { name: 'device name · Ready' }));
        });

        const mark = screen.getByTestId('maintenance-overdue');

        expect(mark).toHaveTextContent('Overdue');
        expect(mark.closest('[role="menuitem"]')).toHaveTextContent(/^Maintenance ChecklistOverdue$/);
      });

      test('no machine selected: no badge', () => {
        mockUseHasOverdueEssential.mockReturnValue(false);

        const { queryByTestId } = render(
          <CanvasContext value={{ selectedDevice: null } as any}>
            <SelectMachineButton />
          </CanvasContext>,
        );

        expect(mockUseHasOverdueEssential).toHaveBeenCalledWith(null);
        expect(queryByTestId('maintenance-overdue-badge')).not.toBeInTheDocument();
      });

      test('offline machine: the badge stays and the click still opens the picker', async () => {
        const { getByRole, getByTestId } = renderButton();

        act(() => jest.advanceTimersByTime(OFFLINE_AFTER_MS));

        const button = getByRole('button', { name: "device name · Can't find this machine. Click to choose another." });

        expect(getByTestId('maintenance-overdue-badge')).toBeInTheDocument();
        expect(button).toHaveAccessibleDescription('Maintenance overdue');
        await act(async () => {
          fireEvent.click(button);
        });
        expect(mockGetDevice).toHaveBeenCalledWith(true);
        expect(mockShowMaintenanceChecklist).not.toHaveBeenCalled();
      });
    });
  });
});
