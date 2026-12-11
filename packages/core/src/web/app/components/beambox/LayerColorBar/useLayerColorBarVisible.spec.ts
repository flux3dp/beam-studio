import { renderHook } from '@testing-library/react';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

const mockUseIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));

const mockUseInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockUseInnerEngravingActive(),
}));

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

import { useLayerColorBarVisible } from './useLayerColorBarVisible';

const setPreference = (value: boolean | undefined) => useGlobalPreferenceStore.setState({ layer_color_bar: value });

describe('useLayerColorBarVisible', () => {
  beforeEach(() => {
    mockUseInnerEngravingActive.mockReturnValue(false);
    mockUseWorkarea.mockReturnValue('fbb1b');
    setPreference(true);
  });

  test('on by default: shown when the preference is on or was never set', () => {
    expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(true);

    setPreference(undefined);
    expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(true);
  });

  test('hidden when turned off', () => {
    setPreference(false);

    expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(false);
  });

  test('shown on a phone-width window too: the pill is no taller than the zoom control', () => {
    mockUseIsMobile.mockReturnValue(true);

    expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(true);
    mockUseIsMobile.mockReturnValue(false);
  });

  test('hidden in an inner engraving document', () => {
    mockUseInnerEngravingActive.mockReturnValue(true);

    expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(false);
  });

  test('shown on machines whose new layers are laser layers, hidden on a printer-only work area', () => {
    for (const workarea of ['fbm1', 'ado1', 'fbm2', 'fpm1', 'fhexa1']) {
      mockUseWorkarea.mockReturnValue(workarea);
      expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(true);
    }

    mockUseWorkarea.mockReturnValue('fuv1');
    expect(renderHook(() => useLayerColorBarVisible()).result.current).toBe(false);
  });
});
