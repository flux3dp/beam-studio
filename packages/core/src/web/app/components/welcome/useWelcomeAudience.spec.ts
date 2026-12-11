import { renderHook } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import useWelcomeAudience from './useWelcomeAudience';

const setBrowserCopies = (status: 'idle' | 'loading' | 'ready', drafts = 0, recents = 0) =>
  useBrowserCopiesStore.setState({
    drafts: Array.from({ length: drafts }, () => ({}) as any),
    recents: Array.from({ length: recents }, () => ({}) as any),
    status,
  });

describe('useWelcomeAudience', () => {
  beforeEach(() => {
    mockIsWeb.mockReturnValue(false);
    setStorage('selected-device', undefined);
    setStorage('recent_files', []);
    setBrowserCopies('idle');
  });

  it('desktop: someone with no machine and no recent file is new', () => {
    expect(renderHook(() => useWelcomeAudience()).result.current).toEqual({ hasMachine: false, isNewcomer: true });
  });

  it('desktop: a recent file or a machine means someone has been here', () => {
    setStorage('recent_files', ['/a.beam']);
    expect(renderHook(() => useWelcomeAudience()).result.current).toEqual({ hasMachine: false, isNewcomer: false });

    setStorage('recent_files', []);
    setStorage('selected-device', { model: 'fbb2', uuid: 'uuid' } as any);
    expect(renderHook(() => useWelcomeAudience()).result.current).toEqual({ hasMachine: true, isNewcomer: false });
  });

  it('web: nobody counts as new until the browser copies are read', () => {
    mockIsWeb.mockReturnValue(true);
    // a desktop list does not count on the web
    setStorage('recent_files', ['/a.beam']);

    setBrowserCopies('loading');
    expect(renderHook(() => useWelcomeAudience()).result.current.isNewcomer).toBe(false);

    setBrowserCopies('ready');
    expect(renderHook(() => useWelcomeAudience()).result.current.isNewcomer).toBe(true);
  });

  it.each([
    ['a draft', 1, 0],
    ['a kept copy', 0, 1],
  ])('web: %s in this browser means someone has been here', (_, drafts, recents) => {
    mockIsWeb.mockReturnValue(true);
    setBrowserCopies('ready', drafts, recents);

    expect(renderHook(() => useWelcomeAudience()).result.current.isNewcomer).toBe(false);
  });
});
