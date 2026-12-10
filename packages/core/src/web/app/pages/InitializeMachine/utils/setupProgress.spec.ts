import { renderHook } from '@testing-library/react';

import { useInitializeMachineStore } from '@core/app/pages/InitializeMachine/store';
import storage from '@core/implementations/storage';

const mockIsFirstRun = jest.fn();

jest.mock('./firstRun', () => ({
  isFirstRun: () => mockIsFirstRun(),
}));

import {
  clearSetupProgress,
  getSetupProgress,
  restoreModelAnnotation,
  saveSetupProgress,
  useSaveSetupProgress,
} from './setupProgress';

const wifiProgress = {
  connection: 'wifi' as const,
  model: 'fbm2' as const,
  route: '#/initialize/connect/connect-wi-fi?model=fbm2',
};

describe('test setupProgress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    mockIsFirstRun.mockReturnValue(true);
    useInitializeMachineStore.getState().set('modelAnnotation', {});
  });

  test('saves, reads and clears the progress on first run', () => {
    saveSetupProgress(wifiProgress);
    expect(getSetupProgress()).toEqual(wifiProgress);

    clearSetupProgress();
    expect(getSetupProgress()).toBeNull();
    expect(storage.get('setup-last-route')).toBeUndefined();
  });

  test('neither saves nor reads when setup was opened from the menu', () => {
    mockIsFirstRun.mockReturnValue(false);
    saveSetupProgress(wifiProgress);
    expect(storage.get('setup-last-route')).toBeUndefined();

    storage.set('setup-last-route', wifiProgress);
    expect(getSetupProgress()).toBeNull();
  });

  test.each([
    ['an unknown model', { ...wifiProgress, model: 'xyz' }],
    ['a route outside setup', { ...wifiProgress, route: '#/studio/beambox' }],
    ['an unknown connection', { ...wifiProgress, connection: 'bluetooth' }],
    ['a broken value', 'connect-wi-fi'],
  ])('drops an entry with %s', (_, value) => {
    storage.set('setup-last-route', value as any);

    expect(getSetupProgress()).toBeNull();
    expect(storage.get('setup-last-route')).toBeUndefined();
  });

  test('restores the Promark Safe+ variant lost with a reload', () => {
    storage.set('setup-last-route', {
      connection: 'usb',
      model: 'fpm1_safe',
      route: '#/initialize/connect/connect-usb?model=fpm1',
    });

    restoreModelAnnotation('fpm1');
    expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({ fpm1: { safe: true } });
  });

  test('does not restore a variant for another model or over a chosen one', () => {
    storage.set('setup-last-route', {
      connection: 'usb',
      model: 'fpm1_safe',
      route: '#/initialize/connect/connect-usb?model=fpm1',
    });

    restoreModelAnnotation('fbm2');
    expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({});

    useInitializeMachineStore.getState().set('modelAnnotation', { fpm1: {} } as any);
    restoreModelAnnotation('fpm1');
    expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({ fpm1: {} });
  });

  describe('useSaveSetupProgress', () => {
    test('saves the page with the variant from the setup store', () => {
      useInitializeMachineStore.getState().set('modelAnnotation', { fpm1: { safe: true } });
      renderHook(() => useSaveSetupProgress('fpm1', '#/initialize/connect/connect-usb?model=fpm1', 'usb'));

      expect(storage.get('setup-last-route')).toEqual({
        connection: 'usb',
        model: 'fpm1_safe',
        route: '#/initialize/connect/connect-usb?model=fpm1',
      });
    });

    test('keeps the saved Promark variant across a reload', () => {
      storage.set('setup-last-route', {
        connection: 'usb',
        model: 'fpm1_safe',
        route: '#/initialize/connect/connect-usb?model=fpm1',
      });
      renderHook(() => useSaveSetupProgress('fpm1', '#/initialize/connect/connect-machine-ip?model=fpm1&usb=1', 'usb'));

      expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({ fpm1: { safe: true } });
      expect(storage.get('setup-last-route')?.model).toBe('fpm1_safe');
    });

    test('saves nothing without a known model', () => {
      renderHook(() => useSaveSetupProgress('', '#/initialize/connect/connect-wi-fi?model=', 'wifi'));
      renderHook(() => useSaveSetupProgress('invalid', '#/initialize/connect/connect-wi-fi?model=invalid', 'wifi'));

      expect(storage.get('setup-last-route')).toBeUndefined();
    });

    test('saves nothing when setup was opened from the menu', () => {
      mockIsFirstRun.mockReturnValue(false);
      renderHook(() => useSaveSetupProgress('fbm2', wifiProgress.route, 'wifi'));

      expect(storage.get('setup-last-route')).toBeUndefined();
    });
  });
});
