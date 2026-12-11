import { useScreenStore } from '@core/app/stores/screenStore';

import type { StarterPack } from './types';

const mockLoadStarter = jest.fn();
const mockGetSelectedDevice = jest.fn();
const mockGetApprovedPack = jest.fn();

jest.mock('./utils/loadStarter', () => ({
  loadStarter: (...args: any[]) => mockLoadStarter(...args),
}));

jest.mock('./utils/document', () => ({
  isPristineDocument: jest.fn(() => true),
  isStarterDocument: jest.fn(() => true),
}));

jest.mock('./utils/scene', () => ({
  compareStarterScene: jest.fn(() => 'same'),
  readStarterScene: jest.fn(() => null),
}));

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

jest.mock('./utils/packs', () => {
  const actual = jest.requireActual('./utils/packs');

  return { ...actual, getApprovedPack: (...args: any[]) => mockGetApprovedPack(...args) };
});

import { STARTER_PACKS } from './manifest';
import {
  canMakeFirstProject,
  closeFirstProjectGuide,
  isEditorTarget,
  openFirstProjectGuide,
} from './openFirstProjectGuide';
import { useFirstProjectGuideStore } from './store';

const machine = { model: 'fbm2' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };
const approved = { approvedReview: 'fixture-review', model: 'fbm2' } as StarterPack;
const guide = () => useFirstProjectGuideStore.getState();

describe('openFirstProjectGuide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetSelectedDevice.mockReturnValue(null);
    mockGetApprovedPack.mockImplementation((model) => jest.requireActual('./utils/packs').getApprovedPack(model));
  });

  test("lets only beamo II make the project (its pack is enabled for the owner's test)", () => {
    expect(STARTER_PACKS.filter((pack) => pack.approvedReview).map(({ model }) => model)).toEqual(['fbm2']);
    expect(canMakeFirstProject('fbm1')).toBe(false);
    expect(canMakeFirstProject('fbm2')).toBe(true);
    expect(canMakeFirstProject(undefined)).toBe(false);
  });

  test('a make request reads while its model has no approved pack, and records nothing', () => {
    const onBackToChecklist = jest.fn();

    mockGetApprovedPack.mockReturnValue(null);
    mockGetSelectedDevice.mockReturnValue(machine);
    openFirstProjectGuide({ intent: 'make', machine, onBackToChecklist, onComplete: jest.fn() });

    expect(guide()).toMatchObject({
      isOpen: true,
      machine: { name: 'Lab A' },
      mode: 'reading',
      onBackToChecklist,
      onComplete: null,
      step: 'project',
    });
    expect(mockLoadStarter).not.toHaveBeenCalled();
  });

  describe('with an approved fixture pack', () => {
    beforeEach(() => mockGetApprovedPack.mockImplementation((model) => (model === 'fbm2' ? approved : null)));

    test('the same machine can be read or made: only the make request gets the physical edition', () => {
      const onComplete = jest.fn();

      mockGetSelectedDevice.mockReturnValue({ ...machine, name: 'Renamed' });

      openFirstProjectGuide({ intent: 'read', machine, onComplete });
      expect(guide()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });

      openFirstProjectGuide({ intent: 'make', machine, machineLabel: 'Lab A · beamo II · …0001', onComplete });
      expect(guide()).toMatchObject({ machineLabel: 'Lab A · beamo II · …0001', mode: 'physical', onComplete });
      expect(guide().pack).toBe(approved);
    });

    test('making needs the machine to be the selected, discovered target', () => {
      const onComplete = jest.fn();

      // nothing selected, or a machine of the same name selected
      openFirstProjectGuide({ intent: 'make', machine, onComplete });
      expect(guide().mode).toBe('reading');

      mockGetSelectedDevice.mockReturnValue({ ...machine, serial: 'FAKE000002', uuid: 'fake-uuid-b' });
      openFirstProjectGuide({ intent: 'make', machine, onComplete });
      expect(guide().mode).toBe('reading');
    });

    test('a phone reads', () => {
      mockGetSelectedDevice.mockReturnValue(machine);
      useScreenStore.setState({ isMobile: true });
      openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() });

      expect(guide()).toMatchObject({ mode: 'reading', onComplete: null });
      expect(canMakeFirstProject('fbm2')).toBe(false);
    });

    test('reading asks nothing of the machine', () => {
      openFirstProjectGuide({ intent: 'read', machine });
      openFirstProjectGuide({ machine });

      expect(mockGetSelectedDevice).not.toHaveBeenCalled();
    });

    test('an opener without an intent but with a completion asks to make', () => {
      mockGetSelectedDevice.mockReturnValue(machine);
      openFirstProjectGuide({ machine, onComplete: jest.fn() });

      expect(guide().mode).toBe('physical');
    });
  });

  test('isEditorTarget compares the selected machine by serial or UUID only', () => {
    expect(isEditorTarget(machine)).toBe(false);

    mockGetSelectedDevice.mockReturnValue({ ...machine, name: 'Other name' });
    expect(isEditorTarget(machine)).toBe(true);
    expect(isEditorTarget(undefined)).toBe(false);
  });

  test('remembers the focused element to return to and closes again', () => {
    const opener = document.createElement('button');

    document.body.appendChild(opener);
    opener.focus();

    openFirstProjectGuide();
    expect(guide()).toMatchObject({ isOpen: true, machine: null, mode: 'reading', opener });

    closeFirstProjectGuide();
    expect(guide().isOpen).toBe(false);
    opener.remove();
  });
});
