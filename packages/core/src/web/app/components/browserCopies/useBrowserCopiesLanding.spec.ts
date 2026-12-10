import { act, renderHook } from '@testing-library/react';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockEnsureLoaded = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({ ensureBrowserCopiesLoaded: () => mockEnsureLoaded() }));

import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { DraftMeta } from '@core/helpers/browserCopies/types';

import useBrowserCopiesLanding from './useBrowserCopiesLanding';

describe('useBrowserCopiesLanding', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(true);
  });

  it('selects Recent Files once copies are kept, and only once', () => {
    const onSelect = jest.fn();

    renderHook(() => useBrowserCopiesLanding(onSelect));
    expect(mockEnsureLoaded).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();

    act(() => useBrowserCopiesStore.setState({ retention: 'keep', status: 'ready' }));
    act(() => useBrowserCopiesStore.setState({ drafts: [{ id: 'd1' } as DraftMeta] }));

    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('selects it for a draft even with retention not on, but not for an undecided empty browser', () => {
    const onSelect = jest.fn();

    renderHook(() => useBrowserCopiesLanding(onSelect));
    act(() => useBrowserCopiesStore.setState({ retention: null, status: 'ready' }));
    expect(onSelect).not.toHaveBeenCalled();

    act(() => useBrowserCopiesStore.setState({ drafts: [{ id: 'd1' } as DraftMeta] }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('does nothing in the desktop app', () => {
    const onSelect = jest.fn();

    mockIsWeb.mockReturnValue(false);
    renderHook(() => useBrowserCopiesLanding(onSelect));
    act(() => useBrowserCopiesStore.setState({ retention: 'keep', status: 'ready' }));

    expect(mockEnsureLoaded).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
