import React from 'react';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import en from '@core/app/lang/en';
import { getStorage } from '@core/app/stores/storageStore';
import {
  getDecision,
  getTaskStatus,
  reloadMachineProgress,
  rememberMachine,
  setTaskStatus,
  useMachineProgressStore,
} from '@core/helpers/machineChecklist/progress';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockDevices = jest.fn<IDeviceInfo[], []>(() => []);

jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: () => mockDevices() }));

const mockCalibrateCamera = jest.fn();

jest.mock('@core/app/components/dialogs/camera', () => ({
  calibrateCamera: (...args: unknown[]) => mockCalibrateCamera(...args),
}));

const mockShowMaintenanceChecklist = jest.fn();

jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({
  MAINTENANCE_CHECKLIST_DIALOG_ID: 'maintenance-checklist',
  showMaintenanceChecklist: (...args: unknown[]) => mockShowMaintenanceChecklist(...args),
}));

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: unknown[]) =>
      mockGetDevice(...args),
);

const mockIsIdExist = jest.fn(() => false);
const mockAddDialogComponent = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: (...args: unknown[]) => mockIsIdExist(...args),
  popDialogById: (...args: unknown[]) => mockPopDialogById(...args),
}));
jest.mock('@core/helpers/hashHelper', () => ({ checkIsAtEditor: () => true, isAtPage: () => true }));

const mockIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({
  isMobile: () => mockIsMobile(),
  useIsMobile: () => mockIsMobile(),
}));

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

const mockCanMakeFirstProject = jest.fn((_model?: string) => false);
const mockOpenFirstProjectGuide = jest.fn();
const mockIsEditorTarget = jest.fn((_device?: unknown) => true);

jest.mock('@core/app/components/FirstProjectGuide/openFirstProjectGuide', () => ({
  canMakeFirstProject: (model?: string) => mockCanMakeFirstProject(model),
  isEditorTarget: (device?: unknown) => mockIsEditorTarget(device),
  openFirstProjectGuide: (...args: unknown[]) => mockOpenFirstProjectGuide(...args),
}));

import { showMachineChecklist, showMachineChecklistFromHelp } from './showMachineChecklist';
import { useMachineChecklistStore } from './useMachineChecklistStore';

import MachineChecklist from './index';

const t = en.machine_checklist;
const guide = en.first_project_guide;
const KEY_A = 'serial:FAKESN0001';
const KEY_B = 'serial:FAKESN0002';

const deviceA = {
  ipaddr: '192.168.1.23',
  model: 'fbm1',
  name: 'Lab A',
  serial: 'FAKESN0001',
  st_id: 0,
  uuid: 'fake-uuid-a',
} as IDeviceInfo;
// the same display name on purpose
const deviceB = { ...deviceA, ipaddr: '192.168.1.24', serial: 'FAKESN0002', uuid: 'fake-uuid-b' } as IDeviceInfo;

const open = (key?: string) => {
  useMachineChecklistStore.getState().reset(key);

  return render(<MachineChecklist onClose={jest.fn()} />);
};

const row = (task: string) => document.querySelector<HTMLElement>(`[data-task="${task}"]`)!;
const summary = () => screen.getByTestId('checklist-summary').textContent;
const calibrateButton = () =>
  within(row('camera-basic')).getByRole('button', { name: en.topbar.menu.calibrate_beambox_camera });

describe('MachineChecklist', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    reloadMachineProgress();
    useMachineProgressStore.setState({ saveFailed: false, unsaved: {} });
    mockIsMobile.mockReturnValue(false);
    mockIsIdExist.mockReturnValue(false);
    mockCanMakeFirstProject.mockReturnValue(false);
    mockIsEditorTarget.mockReturnValue(true);
    mockDevices.mockReturnValue([deviceA, deviceB]);
    rememberMachine(deviceA);
    rememberMachine(deviceB);
  });

  test('names the machine and lists its three rows, all To do', () => {
    open(KEY_A);

    expect(screen.getByTestId('checklist-machine')).toHaveTextContent('Lab A · beamo · 192.168.1.23');
    expect(summary()).toBe('0 done · 0 skipped');
    expect(within(row('camera-basic')).getByTestId('status-camera-basic')).toHaveTextContent(t.status.todo);
    expect(row('test-engraving')).toBeInTheDocument();
    expect(row('maintenance-review')).toBeInTheDocument();
  });

  describe('calibration (AC2)', () => {
    test('a cancelled calibration leaves the row To do; a completed one marks it Done', async () => {
      open(KEY_A);
      mockCalibrateCamera.mockResolvedValueOnce(false);
      fireEvent.click(calibrateButton());

      await waitFor(() => expect(mockCalibrateCamera).toHaveBeenCalledWith(deviceA));
      // the checklist steps aside while calibration has focus, and comes back
      expect(mockPopDialogById).toHaveBeenCalledWith('machine-checklist');
      await waitFor(() => expect(mockAddDialogComponent).toHaveBeenCalledTimes(1));
      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('todo');

      mockCalibrateCamera.mockResolvedValueOnce(true);
      fireEvent.click(calibrateButton());

      await waitFor(() => expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('done'));
      expect(getDecision(KEY_A, 'camera-basic')?.source).toBe('calibration-result');
      expect(within(row('camera-basic')).getByTestId('status-camera-basic')).toHaveTextContent(t.status.done);
    });

    test('a failed or busy launch credits nothing', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      open(KEY_A);
      mockCalibrateCamera.mockRejectedValueOnce(new Error('disconnected'));
      fireEvent.click(calibrateButton());

      await waitFor(() => expect(mockAddDialogComponent).toHaveBeenCalled());
      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('todo');
    });

    test('a result that arrives after switching machines marks only the machine it was launched for', async () => {
      let finish: (value: boolean) => void = () => {};

      mockCalibrateCamera.mockReturnValueOnce(new Promise<boolean>((resolve) => (finish = resolve)));
      open(KEY_A);
      fireEvent.click(calibrateButton());
      await waitFor(() => expect(mockCalibrateCamera).toHaveBeenCalled());

      // meanwhile the operator opens B's list
      mockIsIdExist.mockReturnValue(true);
      act(() => {
        showMachineChecklist(KEY_B);
      });

      await act(async () => finish(true));

      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('done');
      expect(getTaskStatus(KEY_B, 'camera-basic')).toBe('todo');
      // the return does not take the open list away from B
      expect(useMachineChecklistStore.getState().machineKey).toBe(KEY_B);
    });

    test('a Skip made while calibration ran wins over its late result', async () => {
      let finish: (value: boolean) => void = () => {};

      mockCalibrateCamera.mockReturnValueOnce(new Promise<boolean>((resolve) => (finish = resolve)));
      open(KEY_A);
      fireEvent.click(calibrateButton());
      await waitFor(() => expect(mockCalibrateCamera).toHaveBeenCalled());

      setTaskStatus(KEY_A, 'camera-basic', 'skipped');
      await act(async () => finish(true));

      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('skipped');
    });
  });

  describe('decisions and closure (AC3)', () => {
    test('two done and one skipped collapse the list; Show steps reopens it for correction', () => {
      open(KEY_A);

      fireEvent.click(within(row('camera-basic')).getByText(t.already_done));
      fireEvent.click(within(row('test-engraving')).getByText(t.view_steps));
      fireEvent.click(screen.getByText(t.i_made_test_engraving));
      fireEvent.click(within(row('maintenance-review')).getByText(t.skip));

      expect(summary()).toBe('2 done · 1 skipped');
      expect(document.querySelector('[data-task]')).toBeNull();

      const showSteps = screen.getByRole('button', { name: t.show_steps });

      expect(showSteps).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(showSteps);
      expect(screen.getByRole('button', { name: t.hide_steps })).toHaveAttribute('aria-expanded', 'true');

      // undo the skip
      fireEvent.click(within(row('maintenance-review')).getByText(t.mark_todo));
      expect(getTaskStatus(KEY_A, 'maintenance-review')).toBe('todo');
      expect(summary()).toBe('2 done · 0 skipped');
      expect(screen.getByTestId('checklist-announcement')).toHaveTextContent(
        `${t.tasks.maintenance_review}: ${t.status.todo}`,
      );
    });

    test('a status change keeps focus in its row, on the control that replaced the activated one', async () => {
      // Lab A not found: the row's primary action is disabled and cannot take focus
      mockDevices.mockReturnValue([deviceB]);
      open(KEY_A);
      expect(calibrateButton()).toBeDisabled();

      const camera = () => row('camera-basic');

      within(camera()).getByText(t.skip).closest('button')!.focus();
      fireEvent.click(within(camera()).getByText(t.skip));
      await waitFor(() => expect(within(camera()).getByText(t.mark_todo).closest('button')).toHaveFocus());

      fireEvent.click(within(camera()).getByText(t.mark_todo));
      await waitFor(() => expect(within(camera()).getByText(t.already_done).closest('button')).toHaveFocus());

      fireEvent.click(within(camera()).getByText(t.already_done));
      await waitFor(() => expect(within(camera()).getByText(t.mark_todo).closest('button')).toHaveFocus());
      expect(document.activeElement).not.toBe(document.body);
    });

    test('opening the maintenance checklist logs nothing; review is acknowledged explicitly', () => {
      open(KEY_A);

      fireEvent.click(within(row('maintenance-review')).getByText(t.open_checklist));

      expect(mockShowMaintenanceChecklist).toHaveBeenCalledWith('FAKESN0001', expect.any(Function));
      expect(getTaskStatus(KEY_A, 'maintenance-review')).toBe('todo');

      // the operator closes the maintenance checklist and comes back
      act(() => mockShowMaintenanceChecklist.mock.calls[0][1]());
      expect(mockAddDialogComponent).toHaveBeenCalled();

      fireEvent.click(within(row('maintenance-review')).getByText(t.i_reviewed_checklist));

      expect(getTaskStatus(KEY_A, 'maintenance-review')).toBe('done');
      expect(getStorage('maintenance-records')).toEqual({});
    });

    test('switching machines reads the other list without touching the first', () => {
      setTaskStatus(KEY_A, 'camera-basic', 'done');
      open(KEY_A);
      expect(summary()).toBe('1 done · 0 skipped');

      act(() => {
        mockIsIdExist.mockReturnValue(true);
        showMachineChecklist(KEY_B);
      });

      expect(screen.getByTestId('checklist-machine')).toHaveTextContent('Lab A · beamo · 192.168.1.24');
      expect(summary()).toBe('0 done · 0 skipped');
      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('done');
    });
  });

  describe('no machine, offline and phone (AC4)', () => {
    test('without a machine it offers the ordinary picker and credits nothing', async () => {
      open(undefined);

      expect(screen.getByText(t.no_machine)).toBeInTheDocument();
      expect(document.querySelector('[data-task]')).toBeNull();

      mockGetDevice.mockResolvedValueOnce({ device: deviceA });
      fireEvent.click(screen.getByText(t.select_machine));

      await waitFor(() => expect(mockGetDevice).toHaveBeenCalledWith(true));
      await waitFor(() => expect(useMachineChecklistStore.getState().machineKey).toBe(KEY_A));
    });

    test('an offline machine keeps its saved rows, and says why calibration is unavailable', () => {
      jest.useFakeTimers();
      setTaskStatus(KEY_A, 'test-engraving', 'done');
      // only B is online: it never enables A's actions
      mockDevices.mockReturnValue([deviceB]);
      open(KEY_A);

      expect(calibrateButton()).toBeDisabled();
      expect(row('camera-basic')).toHaveTextContent('Looking for Lab A…');

      act(() => jest.advanceTimersByTime(5000));

      expect(row('camera-basic')).toHaveTextContent('Lab A is offline. Reconnect to use this action.');
      expect(within(row('test-engraving')).getByTestId('status-test-engraving')).toHaveTextContent(t.status.done);
      // never been opened in maintenance and not in reach: not selectable there
      expect(within(row('maintenance-review')).getByRole('button', { name: t.open_checklist })).toBeDisabled();
      expect(row('maintenance-review')).toHaveTextContent(t.maintenance_offline);
      // reading and acknowledging still work
      expect(within(row('camera-basic')).getByText(t.already_done)).toBeEnabled();
      jest.useRealTimers();
    });

    test('on a phone a connected machine still cannot start calibration', () => {
      mockIsMobile.mockReturnValue(true);
      open(KEY_A);

      expect(calibrateButton()).toBeDisabled();
      expect(row('camera-basic')).toHaveTextContent(t.computer_only);
      fireEvent.click(within(row('camera-basic')).getByText(t.skip));
      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('skipped');
    });

    test('a model without checklist steps says so', () => {
      rememberMachine({ ...deviceA, model: 'fuv1' as never, serial: 'FAKESN0003', uuid: 'fake-uuid-c' });
      mockDevices.mockReturnValue([]);
      open('serial:FAKESN0003');

      expect(screen.getByText(t.no_steps)).toBeInTheDocument();
    });
  });

  describe('icons and the large check (AC2)', () => {
    const medallion = (task: string) => within(row(task)).queryByTestId('check-medallion');
    const summaryCheck = () =>
      screen.getByTestId('checklist-summary').parentElement!.querySelector('[data-testid="check-medallion"]');

    test('each row starts with its own decorative tile; a skipped one is muted', () => {
      open(KEY_A);

      ['camera-basic', 'test-engraving', 'maintenance-review'].forEach((task) => {
        const tile = within(row(task)).getByTestId(`tile-${task}`);

        expect(tile).toHaveAttribute('aria-hidden', 'true');
        expect(row(task).firstElementChild).toBe(tile);
      });

      fireEvent.click(within(row('maintenance-review')).getByText(t.skip));
      expect(within(row('maintenance-review')).getByTestId('tile-maintenance-review')).toHaveClass('muted');
      expect(within(row('maintenance-review')).getByTestId('status-maintenance-review')).toHaveTextContent(
        t.status.skipped,
      );
      expect(medallion('maintenance-review')).toBeNull();
    });

    test('only a saved Done gets the large check, which settles in once when marked here', () => {
      setTaskStatus(KEY_A, 'test-engraving', 'done');
      open(KEY_A);

      // a Done read back from storage shows it at rest
      expect(medallion('test-engraving')).not.toHaveClass('settle');
      expect(medallion('camera-basic')).toBeNull();

      fireEvent.click(within(row('camera-basic')).getByText(t.already_done));
      expect(medallion('camera-basic')).toHaveClass('settle');
      expect(within(row('camera-basic')).getByTestId('status-camera-basic')).toHaveTextContent(t.status.done);

      // taken back, then marked done elsewhere (another tab): no motion
      fireEvent.click(within(row('camera-basic')).getByText(t.mark_todo));
      expect(medallion('camera-basic')).toBeNull();
      act(() => setTaskStatus(KEY_A, 'camera-basic', 'done'));
      expect(medallion('camera-basic')).not.toHaveClass('settle');
    });

    test('an unsaved Done keeps its words and Not saved; the check comes with the saved retry', () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});

      const set = jest.spyOn(storage, 'set').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      open(KEY_A);
      fireEvent.click(within(row('camera-basic')).getByText(t.already_done));

      expect(within(row('camera-basic')).getByTestId('status-camera-basic')).toHaveTextContent(
        `${t.status.done} · ${t.not_saved}`,
      );
      expect(medallion('camera-basic')).toBeNull();
      expect(screen.getByTestId('checklist-announcement')).toHaveTextContent(
        `${t.tasks.camera_basic}: ${t.status.done}`,
      );

      set.mockRestore();
      fireEvent.click(screen.getByText(t.retry));
      expect(medallion('camera-basic')).toHaveClass('settle');
    });

    test('the last Done collapses the list beside the large check; a mixed list keeps its counts', async () => {
      open(KEY_A);
      fireEvent.click(within(row('camera-basic')).getByText(t.already_done));
      fireEvent.click(within(row('test-engraving')).getByText(t.already_done));
      fireEvent.click(within(row('maintenance-review')).getByText(t.already_done));

      expect(document.querySelector('[data-task]')).toBeNull();
      expect(summary()).toBe('3 done · 0 skipped');
      expect(summaryCheck()).toHaveClass('settle');
      // no animation stands between the change and its announcement or focus
      expect(screen.getByTestId('checklist-announcement')).toHaveTextContent(
        `${t.tasks.maintenance_review}: ${t.status.done}`,
      );
      await waitFor(() => expect(screen.getByRole('button', { name: t.show_steps })).toHaveFocus());

      // corrected to skipped: the counts, no check
      fireEvent.click(screen.getByRole('button', { name: t.show_steps }));
      fireEvent.click(within(row('maintenance-review')).getByText(t.mark_todo));
      fireEvent.click(within(row('maintenance-review')).getByText(t.skip));
      expect(summary()).toBe('2 done · 1 skipped');
      expect(summaryCheck()).toBeNull();
    });

    test('a completed list opened again shows the check at rest', () => {
      setTaskStatus(KEY_A, 'camera-basic', 'done');
      setTaskStatus(KEY_A, 'test-engraving', 'done');
      setTaskStatus(KEY_A, 'maintenance-review', 'done');
      open(KEY_A);

      expect(summaryCheck()).toBeInTheDocument();
      expect(summaryCheck()).not.toHaveClass('settle');
    });
  });

  describe('persistence (AC6)', () => {
    test('a denied write is shown as not saved, with a retry', () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});

      const set = jest.spyOn(storage, 'set').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      open(KEY_A);
      fireEvent.click(within(row('camera-basic')).getByText(t.skip));

      expect(screen.getByRole('alert')).toHaveTextContent(t.save_failed);
      expect(within(row('camera-basic')).getByTestId('status-camera-basic')).toHaveTextContent(
        `${t.status.skipped} · ${t.not_saved}`,
      );

      set.mockRestore();
      fireEvent.click(screen.getByText(t.retry));

      expect(screen.queryByRole('alert')).toBeNull();
      expect(within(row('camera-basic')).getByTestId('status-camera-basic')).toHaveTextContent(t.status.skipped);
    });
  });

  describe('first project guide', () => {
    /** The options of the last openFirstProjectGuide call */
    const guideOptions = () => mockOpenFirstProjectGuide.mock.lastCall![0];
    const machineA = { model: 'fbm1', name: 'Lab A', serial: 'FAKESN0001', uuid: 'fake-uuid-a' };

    test('without an approved project the row keeps View steps; its steps link to the reading edition', () => {
      open(KEY_A);

      expect(mockCanMakeFirstProject).toHaveBeenCalledWith('fbm1');
      expect(within(row('test-engraving')).queryByText(guide.make_example)).toBeNull();
      fireEvent.click(within(row('test-engraving')).getByText(t.view_steps));

      // below the instructions, beside the manual confirmation
      expect(screen.getByText(t.test_engraving_steps)).toBeInTheDocument();
      expect(screen.getByText(t.i_made_test_engraving)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: guide.title_read }));

      // one dialog at a time: the checklist steps aside while the guide is open
      expect(mockPopDialogById).toHaveBeenCalledWith('machine-checklist');
      expect(mockOpenFirstProjectGuide).toHaveBeenCalledTimes(1);
      expect(guideOptions().machine).toEqual(machineA);
      expect(guideOptions()).toMatchObject({ intent: 'read', machineLabel: 'Lab A · beamo · 192.168.1.23' });
      // reading records nothing: the guide gets no completion to call
      expect(guideOptions().onComplete).toBeUndefined();
      expect(getDecision(KEY_A, 'test-engraving')).toBeUndefined();

      // Back to checklist: the same machine, focus on the row that opened it
      act(() => guideOptions().onBackToChecklist());
      expect(mockAddDialogComponent).toHaveBeenCalledWith('machine-checklist', expect.anything());
      expect(useMachineChecklistStore.getState()).toMatchObject({
        focusTarget: 'test-engraving',
        machineKey: KEY_A,
        view: 'list',
      });
    });

    test('View steps shows this model’s focus film above its directions, and records nothing', () => {
      const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
      const pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

      open(KEY_A);
      fireEvent.click(within(row('test-engraving')).getByText(t.view_steps));

      const sources = () => [...document.querySelectorAll('source')].map((source) => source.getAttribute('src'));

      // original beamo: without the autofocus add-on unless the owner picks it
      expect(sources()).toEqual(['video/bm_focus.webm', 'video/bm_focus.mp4']);
      expect(screen.getByText(en.calibration.please_refocus.beamo)).toBeInTheDocument();
      expect(screen.getByText(en.calibration.with_af)).toBeInTheDocument();
      expect(document.querySelectorAll('video')).toHaveLength(1);
      expect(getDecision(KEY_A, 'test-engraving')).toBeUndefined();

      // Back puts the film away
      fireEvent.click(screen.getByText(t.back_to_checklist));
      expect(document.querySelector('video')).toBeNull();
      expect(pause).toHaveBeenCalled();
      play.mockRestore();
      pause.mockRestore();
    });

    test('a beamo II without the example gets the original beamo II focus film', () => {
      const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
      const bm2 = {
        ...deviceA,
        model: 'fbm2',
        name: 'Studio',
        serial: 'FAKESN0009',
        uuid: 'fake-uuid-9',
      } as IDeviceInfo;

      rememberMachine(bm2);
      mockDevices.mockReturnValue([bm2]);
      open('serial:FAKESN0009');
      fireEvent.click(within(row('test-engraving')).getByText(t.view_steps));

      expect(document.querySelector('source')).toHaveAttribute('src', 'video/bm2-focus.webm');
      expect(screen.getByText(en.calibration.beamo2_autofocus_material)).toBeInTheDocument();
      expect(screen.getByText(en.first_project_guide.focus_stow_probe)).toBeInTheDocument();
      play.mockRestore();
    });

    test('with an approved project the row makes it, bound to this machine, and its completion marks this row', () => {
      mockCanMakeFirstProject.mockReturnValue(true);
      open(KEY_A);

      expect(within(row('test-engraving')).queryByText(t.view_steps)).toBeNull();
      fireEvent.click(within(row('test-engraving')).getByRole('button', { name: guide.make_example }));

      expect(mockPopDialogById).toHaveBeenCalledWith('machine-checklist');
      expect(guideOptions().machine).toEqual(machineA);
      expect(guideOptions().intent).toBe('make');
      expect(mockIsEditorTarget).toHaveBeenCalledWith(deviceA);
      // opening it records nothing
      expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('todo');

      guideOptions().onComplete();
      expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('done');
      expect(getDecision(KEY_A, 'test-engraving')?.source).toBe('first-project');
      // idempotent: a repeated confirmation leaves the decision as it is
      guideOptions().onComplete();
      expect(getDecision(KEY_A, 'test-engraving')?.rev).toBe(1);
    });

    test('beside Engrave the example the row reads the same machine’s guide, which records nothing', () => {
      mockCanMakeFirstProject.mockReturnValue(true);
      open(KEY_A);

      fireEvent.click(within(row('test-engraving')).getByRole('button', { name: guide.title_read }));
      expect(guideOptions()).toMatchObject({ intent: 'read', machine: machineA });
      expect(guideOptions().onComplete).toBeUndefined();

      act(() => guideOptions().onBackToChecklist());
      expect(useMachineChecklistStore.getState()).toMatchObject({ focusTarget: 'test-engraving', machineKey: KEY_A });
    });

    test('without Engrave the example the row has no separate read action (View steps links to it)', () => {
      open(KEY_A);

      expect(within(row('test-engraving')).queryByRole('button', { name: guide.title_read })).toBeNull();
    });

    test('an approved model that is offline or not the editor target keeps View steps', () => {
      mockCanMakeFirstProject.mockReturnValue(true);
      mockIsEditorTarget.mockReturnValue(false);
      open(KEY_A);

      expect(within(row('test-engraving')).queryByText(guide.make_example)).toBeNull();
      expect(within(row('test-engraving')).getByText(t.view_steps)).toBeInTheDocument();

      mockIsEditorTarget.mockReturnValue(true);
      mockDevices.mockReturnValue([deviceB]);
      open(KEY_A);
      expect(within(row('test-engraving')).getAllByText(t.view_steps)).not.toHaveLength(0);
    });

    test('a piece made outside the guide can still be recorded on the row', () => {
      mockCanMakeFirstProject.mockReturnValue(true);
      open(KEY_A);

      fireEvent.click(within(row('test-engraving')).getByText(t.already_done));
      expect(getDecision(KEY_A, 'test-engraving')?.source).toBe('operator');
      expect(mockOpenFirstProjectGuide).not.toHaveBeenCalled();
    });

    test('the completion marks only the machine the guide was opened for', () => {
      mockCanMakeFirstProject.mockReturnValue(true);
      open(KEY_A);
      fireEvent.click(within(row('test-engraving')).getByText(guide.make_example));

      const { onBackToChecklist, onComplete } = guideOptions();

      // meanwhile the operator opens B's list from the machine menu
      mockIsIdExist.mockReturnValue(true);
      act(() => {
        showMachineChecklist(KEY_B);
      });
      onComplete();

      expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('done');
      expect(getTaskStatus(KEY_B, 'test-engraving')).toBe('todo');
      // Back to checklist does not take the open list away from B
      act(() => onBackToChecklist());
      expect(useMachineChecklistStore.getState().machineKey).toBe(KEY_B);
    });

    test('a completion that could not be saved rejects, so the guide offers Retry', () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockCanMakeFirstProject.mockReturnValue(true);
      open(KEY_A);
      fireEvent.click(within(row('test-engraving')).getByText(guide.make_example));

      const set = jest.spyOn(storage, 'set').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      expect(() => guideOptions().onComplete()).toThrow();
      expect(useMachineProgressStore.getState().saveFailed).toBe(true);

      set.mockRestore();
      expect(() => guideOptions().onComplete()).not.toThrow();
      expect(useMachineProgressStore.getState().saveFailed).toBe(false);
      reloadMachineProgress();
      expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('done');
    });

    test('without a machine it reads the guide, records nothing and comes back to the same state', () => {
      const stored = storage.get('machine-onboarding');

      open(undefined);
      fireEvent.click(screen.getByRole('button', { name: guide.title_read }));

      expect(mockPopDialogById).toHaveBeenCalledWith('machine-checklist');
      expect(guideOptions().machine).toBeUndefined();
      expect(guideOptions().onComplete).toBeUndefined();
      expect(storage.get('machine-onboarding')).toEqual(stored);

      act(() => guideOptions().onBackToChecklist());
      expect(useMachineChecklistStore.getState()).toMatchObject({ focusTarget: 'read-guide', machineKey: undefined });
    });

    test('on return focus goes to the link that opened the guide', async () => {
      useMachineChecklistStore.getState().reset(undefined, 'read-guide');
      render(<MachineChecklist onClose={jest.fn()} />);

      await waitFor(() => expect(screen.getByRole('button', { name: guide.title_read })).toHaveFocus());
    });

    test('on return to a completed list, focus goes to Show steps', async () => {
      setTaskStatus(KEY_A, 'camera-basic', 'done');
      setTaskStatus(KEY_A, 'test-engraving', 'done');
      setTaskStatus(KEY_A, 'maintenance-review', 'skipped');
      useMachineChecklistStore.getState().reset(KEY_A, 'test-engraving');
      render(<MachineChecklist onClose={jest.fn()} />);

      await waitFor(() => expect(screen.getByRole('button', { name: t.show_steps })).toHaveFocus());
    });
  });

  test('Escape leaves the reading panel before it closes the dialog', () => {
    const onClose = jest.fn();

    useMachineChecklistStore.getState().reset(KEY_A);
    render(<MachineChecklist onClose={onClose} />);
    fireEvent.click(within(row('test-engraving')).getByText(t.view_steps));

    const back = screen.getByText(t.back_to_checklist);

    fireEvent.keyDown(back, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(row('test-engraving')).toBeInTheDocument();

    fireEvent.keyDown(row('test-engraving'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('showMachineChecklistFromHelp', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    reloadMachineProgress();
    mockIsIdExist.mockReturnValue(false);
  });

  test('opens the selected machine', () => {
    mockGetSelectedDevice.mockReturnValue(deviceA);
    showMachineChecklistFromHelp();

    expect(useMachineChecklistStore.getState().machineKey).toBe(KEY_A);
    expect(mockAddDialogComponent).toHaveBeenCalledWith('machine-checklist', expect.anything());
  });

  test('otherwise the list last opened on this profile', () => {
    rememberMachine(deviceB);
    showMachineChecklist(KEY_B);
    mockGetSelectedDevice.mockReturnValue(null);
    showMachineChecklistFromHelp();

    expect(useMachineChecklistStore.getState().machineKey).toBe(KEY_B);
  });

  test('an offline selected machine opens by the identity this profile remembers', () => {
    rememberMachine(deviceA);
    storage.set('selected-device', 'fake-uuid-a');
    mockGetSelectedDevice.mockReturnValue(null);
    showMachineChecklistFromHelp();

    expect(useMachineChecklistStore.getState().machineKey).toBe(KEY_A);
  });

  test('otherwise the select-a-machine state, never a nearby machine', () => {
    mockGetSelectedDevice.mockReturnValue(null);
    mockDevices.mockReturnValue([deviceA]);
    showMachineChecklistFromHelp();

    expect(useMachineChecklistStore.getState().machineKey).toBeUndefined();
  });
});
