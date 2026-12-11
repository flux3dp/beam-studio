import type { StarterPack } from '@core/app/components/FirstProjectGuide/types';
import { useScreenStore } from '@core/app/stores/screenStore';
import { getDecision, getTaskStatus, reloadMachineProgress } from '@core/helpers/machineChecklist/progress';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockGetApprovedPack = jest.fn();

jest.mock('@core/app/components/FirstProjectGuide/utils/packs', () => ({
  ...jest.requireActual('@core/app/components/FirstProjectGuide/utils/packs'),
  getApprovedPack: (...args: unknown[]) => mockGetApprovedPack(...args),
}));
jest.mock('@core/app/components/FirstProjectGuide/utils/document', () => ({
  isPristineDocument: () => true,
  isStarterDocument: () => true,
}));
jest.mock('@core/app/components/FirstProjectGuide/utils/loadStarter', () => ({
  loadStarter: jest.fn(),
}));
jest.mock('@core/app/components/FirstProjectGuide/utils/scene', () => ({
  compareStarterScene: () => 'same',
  readStarterScene: () => null,
}));

const mockAddDialogComponent = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => false,
  popDialogById: (...args: unknown[]) => mockPopDialogById(...args),
}));
jest.mock('@core/helpers/hashHelper', () => ({ checkIsAtEditor: () => true, isAtPage: () => true }));
jest.mock('@core/app/components/dialogs/camera', () => ({ calibrateCamera: jest.fn() }));
jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({
  MAINTENANCE_CHECKLIST_DIALOG_ID: 'maintenance-checklist',
  showMaintenanceChecklist: jest.fn(),
}));
jest.mock('@core/helpers/device/get-device', () => jest.fn());
jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: () => [] }));

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

import { useFirstProjectGuideStore } from '@core/app/components/FirstProjectGuide/store';

import { makeFirstProject, readFirstProjectGuide } from './actions';
import type { ChecklistMachine } from './useChecklistMachine';
import { describeMachine } from './useChecklistMachine';
import { useMachineChecklistStore } from './useMachineChecklistStore';

const KEY_A = 'serial:FAKESN0001';
const KEY_B = 'serial:FAKESN0002';
const deviceA = {
  ipaddr: '192.168.1.23',
  model: 'fbm1',
  name: 'Lab A',
  serial: 'FAKESN0001',
  uuid: 'fake-uuid-a',
} as IDeviceInfo;
const machineA: ChecklistMachine = { ...describeMachine(KEY_A, deviceA, undefined), availability: 'live' };
const pack = { approvedReview: 'fake-review-1', model: 'fbm1' } as StarterPack;
const guide = () => useFirstProjectGuideStore.getState();

/** What the operator does in the physical edition before "I made this piece" */
const walkToInspect = () =>
  useFirstProjectGuideStore.setState({ starter: 'loaded', starterName: 'Fake', step: 'inspect' });

describe('the checklist hands over to the first project guide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    reloadMachineProgress();
    useScreenStore.setState({ isMobile: false });
    mockGetApprovedPack.mockReturnValue(null);
    // machine A is the top bar's selected, discovered machine
    mockGetSelectedDevice.mockReturnValue(deviceA);
    guide().close();
  });

  test('the reading edition, opened from a machine, names it and can never mark its row', async () => {
    readFirstProjectGuide(machineA);

    expect(mockPopDialogById).toHaveBeenCalledWith('machine-checklist');
    expect(guide()).toMatchObject({
      isOpen: true,
      machine: { model: 'fbm1', name: 'Lab A', serial: 'FAKESN0001' },
      // the checklist's own line, which tells two machines of the same name apart
      machineLabel: 'Lab A · beamo · 192.168.1.23',
      mode: 'reading',
      onComplete: null,
    });

    walkToInspect();
    await guide().confirmMade();

    expect(getDecision(KEY_A, 'test-engraving')).toBeUndefined();
    expect(storage.get('machine-onboarding')).toBeFalsy();
  });

  test('a machine known only by its UUID is bound by that UUID', () => {
    const uuidOnly = { ...describeMachine('uuid:fake-uuid-c', undefined, { model: 'fbm1', name: 'Lab C' }) };

    readFirstProjectGuide({ ...uuidOnly, availability: 'offline' });

    expect(guide().machine).toEqual({ model: 'fbm1', name: 'Lab C', serial: undefined, uuid: 'fake-uuid-c' });
  });

  test('the physical edition marks the row of the machine it was opened for, once confirmed', async () => {
    mockGetApprovedPack.mockReturnValue(pack);
    makeFirstProject(machineA);

    expect(guide()).toMatchObject({ isOpen: true, mode: 'physical' });
    expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('todo');

    // reading the same machine's guide never gets the physical edition
    readFirstProjectGuide(machineA);
    expect(guide()).toMatchObject({ mode: 'reading', onComplete: null });
    makeFirstProject(machineA);

    walkToInspect();
    await guide().confirmMade();

    expect(guide().completion).toBe('saved');
    expect(getDecision(KEY_A, 'test-engraving')).toMatchObject({ source: 'first-project', status: 'done' });
    expect(getTaskStatus(KEY_B, 'test-engraving')).toBe('todo');

    // its last page goes back to this machine's list, on the row
    guide().onBackToChecklist!();
    expect(mockAddDialogComponent).toHaveBeenCalledWith('machine-checklist', expect.anything());
    expect(useMachineChecklistStore.getState()).toMatchObject({ focusTarget: 'test-engraving', machineKey: KEY_A });
  });

  test('a completion that could not be saved shows the guide its save error, and Retry saves it', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetApprovedPack.mockReturnValue(pack);
    makeFirstProject(machineA);
    walkToInspect();

    const set = jest.spyOn(storage, 'set').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    await guide().confirmMade();
    expect(guide().completion).toBe('failed');

    set.mockRestore();
    await guide().retryCompletion();

    expect(guide().completion).toBe('saved');
    reloadMachineProgress();
    expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('done');
  });

  test('on a phone the same row only reads', () => {
    mockGetApprovedPack.mockReturnValue(pack);
    useScreenStore.setState({ isMobile: true });
    makeFirstProject(machineA);

    expect(guide()).toMatchObject({ mode: 'reading', onComplete: null });
  });

  test('a machine that stopped being the editor target when the guide opens reads, and records nothing', async () => {
    mockGetApprovedPack.mockReturnValue(pack);
    mockGetSelectedDevice.mockReturnValue(null);
    makeFirstProject(machineA);

    expect(guide()).toMatchObject({ mode: 'reading', onComplete: null });
    walkToInspect();
    await guide().confirmMade();
    expect(getDecision(KEY_A, 'test-engraving')).toBeUndefined();
  });
});
