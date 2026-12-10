import { useScreenStore } from '@core/app/stores/screenStore';

const mockLoadStarter = jest.fn();

jest.mock('./utils/loadStarter', () => ({
  loadStarter: (...args: any[]) => mockLoadStarter(...args),
}));

jest.mock('./utils/document', () => ({
  isPristineDocument: jest.fn(() => true),
  isStarterDocument: jest.fn(() => true),
}));

import { STARTER_PACKS } from './manifest';
import { canMakeFirstProject, closeFirstProjectGuide, openFirstProjectGuide } from './openFirstProjectGuide';
import { useFirstProjectGuideStore } from './store';

describe('openFirstProjectGuide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
  });

  test('ships no approved starter yet, so no model can make the project', () => {
    expect(STARTER_PACKS.filter((pack) => pack.approvedReview)).toEqual([]);
    expect(canMakeFirstProject('fbm1')).toBe(false);
    expect(canMakeFirstProject('fbb2')).toBe(false);
    expect(canMakeFirstProject(undefined)).toBe(false);
  });

  test('a beamo row opens the reading edition until its pack is approved', () => {
    const onBackToChecklist = jest.fn();
    const onComplete = jest.fn();

    openFirstProjectGuide({
      machine: { model: 'fbm1', name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' },
      onBackToChecklist,
      onComplete,
    });

    expect(useFirstProjectGuideStore.getState()).toMatchObject({
      isOpen: true,
      machine: { name: 'Lab A' },
      mode: 'reading',
      onBackToChecklist,
      onComplete,
      step: 'safety',
    });
    expect(mockLoadStarter).not.toHaveBeenCalled();
  });

  test('remembers the focused element to return to and closes again', () => {
    const opener = document.createElement('button');

    document.body.appendChild(opener);
    opener.focus();

    openFirstProjectGuide();
    expect(useFirstProjectGuideStore.getState()).toMatchObject({ isOpen: true, machine: null, opener });

    closeFirstProjectGuide();
    expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    opener.remove();
  });
});
