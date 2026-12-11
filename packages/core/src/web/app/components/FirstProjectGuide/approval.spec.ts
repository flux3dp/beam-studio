import { useScreenStore } from '@core/app/stores/screenStore';

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));
jest.mock('./utils/loadStarter', () => ({ loadStarter: jest.fn() }));
jest.mock('./utils/document', () => ({
  getDocumentName: () => null,
  isPristineDocument: () => true,
  isStarterDocument: () => true,
}));
jest.mock('./utils/scene', () => ({
  compareStarterScene: () => 'same',
  readStarterScene: () => null,
  verifyStarterScene: async () => null,
}));

/**
 * The release switch (PRD §9 PR 7): approving the beamo II pack is the one change of its
 * `approvedReview` in `manifest.ts`. With a fixture approval the whole physical entry opens for
 * exactly `fbm2`; without it, the same calls read.
 */
jest.mock('./manifest', () => {
  const actual = jest.requireActual('./manifest');
  const approved = { ...actual.BM2_SPACE_BADGE, approvedReview: 'fixture-review-for-tests' };

  return { ...actual, BM2_SPACE_BADGE: approved, READING_EXAMPLE_PACK: approved, STARTER_PACKS: [approved] };
});

import { BM2_SPACE_BADGE } from './manifest';
import { canMakeFirstProject, openFirstProjectGuide } from './openFirstProjectGuide';
import { useFirstProjectGuideStore } from './store';
import { getApprovedPack, getPilotModels } from './utils/packs';

const machine = { model: 'fbm2' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };
const guide = () => useFirstProjectGuideStore.getState();

describe('approving the beamo II pack', () => {
  beforeEach(() => {
    useScreenStore.setState({ isMobile: false });
    mockGetSelectedDevice.mockReturnValue(machine);
  });

  test('offers Engrave the example for beamo II only', () => {
    expect(getApprovedPack('fbm2')).toBe(BM2_SPACE_BADGE);
    expect(getPilotModels()).toEqual(['fbm2']);
    expect(canMakeFirstProject('fbm2')).toBe(true);
    expect(canMakeFirstProject('fbm1')).toBe(false);
    expect(canMakeFirstProject('fbb2')).toBe(false);
  });

  test('the selected, live beamo II gets the physical edition with the reviewed pack; reading stays reading', () => {
    const onComplete = jest.fn();

    openFirstProjectGuide({ intent: 'make', machine, onComplete });
    expect(guide()).toMatchObject({ mode: 'physical', onComplete, pack: BM2_SPACE_BADGE });

    openFirstProjectGuide({ intent: 'read', machine });
    expect(guide()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });

    // a machine that is not the editor's live target still reads
    mockGetSelectedDevice.mockReturnValue(null);
    openFirstProjectGuide({ intent: 'make', machine, onComplete });
    expect(guide().mode).toBe('reading');
  });
});
