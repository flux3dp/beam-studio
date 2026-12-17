import React from 'react';

import { PreviewSpeedLevel } from '@core/app/actions/beambox/constant';
import alertConstants from '@core/app/constants/alert-constants';
import lang from '@core/app/lang/en';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

import BasePreviewManager from './BasePreviewManager';

const mockGetState = jest.fn();

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: {
    getState: () => mockGetState(),
  },
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  model: 'fbm1',
}));

const mockGetGlobalPreferenceStore = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: {
    getState: () => mockGetGlobalPreferenceStore(),
  },
}));

const mockAlertConfigRead = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args) => mockAlertConfigRead(...args),
}));

const mockSelect = jest.fn();
const mockDisconnectCamera = jest.fn();
const mockKick = jest.fn();
const mockTakeOnePicture = jest.fn();
const mockGetControl = jest.fn();
const mockRawMove = jest.fn();
const mockEnterRawMode = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  disconnectCamera: (...args) => mockDisconnectCamera(...args),
  enterRawMode: (...args) => mockEnterRawMode(...args),
  getControl: (...args) => mockGetControl(...args),
  kick: (...args) => mockKick(...args),
  rawMove: (...args) => mockRawMove(...args),
  select: (...args) => mockSelect(...args),
  takeOnePicture: (...args) => mockTakeOnePicture(...args),
}));

const mockGetAddOnInfo = jest.fn();

jest.mock('@core/app/constants/addOn', () => ({
  getAddOnInfo: (...args) => mockGetAddOnInfo(...args),
}));

const mockGetWorkarea = jest.fn();

jest.mock('@core/app/constants/workarea-constants', () => ({
  getWorkarea: (...args) => mockGetWorkarea(...args),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
}));

const mockOpenMessage = jest.fn();

const mockCloseMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: {
    closeMessage: (...args) => mockCloseMessage(...args),
    openMessage: (...args) => mockOpenMessage(...args),
  },
  MessageLevel: { LOADING: 'loading', SUCCESS: 'success' },
}));

let mockEscHandler: (() => void) | null = null;
const mockUnregisterEsc = jest.fn();

jest.mock('@core/helpers/shortcuts', () => ({
  on: (_keys: string[], handler: () => void) => {
    mockEscHandler = handler;

    return mockUnregisterEsc;
  },
}));

const mockCreateObjectURL = jest.fn();
const mockDeviceInfo = { model: 'fbm1' } as IDeviceInfo;

describe('test BasePreviewManager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.URL.createObjectURL = mockCreateObjectURL;
  });

  test('unimplemented methods', () => {
    const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

    expect(basePreviewManager.setup()).rejects.toThrow('Method not implemented.');
    expect(basePreviewManager.preview(0, 0)).rejects.toThrow('Method not implemented.');
    expect(basePreviewManager.previewRegion(0, 100, 0, 100)).rejects.toThrow('Method not implemented.');
  });

  test('end', async () => {
    const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

    mockSelect.mockResolvedValue({ success: true });
    await basePreviewManager.end();
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
    expect(mockKick).toHaveBeenCalledTimes(1);
  });

  test('constrainPreviewXY', () => {
    mockGetWorkarea.mockReturnValue({ pxHeight: 100, pxWidth: 100 });

    const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

    expect(mockGetWorkarea).toHaveBeenCalledTimes(1);
    expect(basePreviewManager.constrainPreviewXY(50, 50)).toEqual({ x: 50, y: 50 });
    expect(basePreviewManager.constrainPreviewXY(150, 150)).toEqual({ x: 100, y: 100 });
    expect(basePreviewManager.constrainPreviewXY(-50, -50)).toEqual({ x: 0, y: 0 });
  });

  test('showMessage prepends messagePrefix to string content only', () => {
    const basePreviewManager = new BasePreviewManager(mockDeviceInfo) as any;

    basePreviewManager.messagePrefix = 'Auto preview: ';
    basePreviewManager.showMessage({ content: 'Capturing' });
    expect(mockOpenMessage).toHaveBeenLastCalledWith(expect.objectContaining({ content: 'Auto preview: Capturing' }));

    const node = { type: 'span' };

    basePreviewManager.showMessage({ content: node });
    expect(mockOpenMessage).toHaveBeenLastCalledWith(expect.objectContaining({ content: node }));
  });

  describe('getPhotoFromMachine', () => {
    test('getPhotoFromMachine no alert', async () => {
      const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

      mockTakeOnePicture.mockResolvedValue({ imgBlob: 'mock-blob' });
      mockCreateObjectURL.mockReturnValue('mock-url');

      const res = await basePreviewManager.getPhotoFromMachine();

      expect(res).toEqual('mock-url');
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockCreateObjectURL).toHaveBeenCalledTimes(1);
      expect(mockCreateObjectURL).toHaveBeenCalledWith('mock-blob');
    });

    test('getPhotoFromMachine skips the cable alert when silent', async () => {
      const basePreviewManager = new BasePreviewManager(mockDeviceInfo) as any;

      basePreviewManager.silent = true;
      mockTakeOnePicture.mockResolvedValue({ imgBlob: 'mock-blob', needCameraCableAlert: true });
      mockAlertConfigRead.mockReturnValue(false);
      mockCreateObjectURL.mockReturnValue('mock-url');

      expect(await basePreviewManager.getPhotoFromMachine()).toBe('mock-url');
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('getPhotoFromMachine no blob', async () => {
      const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

      mockTakeOnePicture.mockResolvedValue(undefined);
      await expect(basePreviewManager.getPhotoFromMachine()).rejects.toThrow(
        lang.message.camera.ws_closed_unexpectedly,
      );
    });

    test('getPhotoFromMachine with alert continue', async () => {
      const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

      mockTakeOnePicture.mockResolvedValue({ imgBlob: 'mock-blob', needCameraCableAlert: true });
      mockCreateObjectURL.mockReturnValue('mock-url');

      const p = basePreviewManager.getPhotoFromMachine();

      await new Promise((r) => setTimeout(r));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith({
        buttonLabels: [lang.message.camera.abort_preview, lang.message.camera.continue_preview],
        callbacks: [expect.any(Function), expect.any(Function)],
        checkbox: {
          callbacks: expect.any(Function),
          text: lang.alert.dont_show_again,
        },
        id: 'camera_cable_alert',
        keyboard: false,
        message: lang.message.camera.camera_cable_unstable,
        primaryButtonIndex: 1,
        type: alertConstants.SHOW_POPUP_WARNING,
      });
      mockPopUp.mock.calls[0][0].callbacks[1]();

      const res = await p;

      expect(res).toEqual('mock-url');
      expect(mockCreateObjectURL).toHaveBeenCalledTimes(1);
      expect(mockCreateObjectURL).toHaveBeenCalledWith('mock-blob');
    });

    test('getPhotoFromMachine with alert abort', async () => {
      const basePreviewManager = new BasePreviewManager(mockDeviceInfo);
      const mockEnd = jest.spyOn(basePreviewManager, 'end');

      mockTakeOnePicture.mockResolvedValue({ imgBlob: 'mock-blob', needCameraCableAlert: true });
      mockCreateObjectURL.mockReturnValue('mock-url');

      const p = basePreviewManager.getPhotoFromMachine();

      await new Promise((r) => setTimeout(r));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith({
        buttonLabels: [lang.message.camera.abort_preview, lang.message.camera.continue_preview],
        callbacks: [expect.any(Function), expect.any(Function)],
        checkbox: {
          callbacks: expect.any(Function),
          text: lang.alert.dont_show_again,
        },
        id: 'camera_cable_alert',
        keyboard: false,
        message: lang.message.camera.camera_cable_unstable,
        primaryButtonIndex: 1,
        type: alertConstants.SHOW_POPUP_WARNING,
      });
      mockPopUp.mock.calls[0][0].callbacks[0]();

      const res = await p;

      expect(res).toBeNull();
      expect(mockCreateObjectURL).not.toHaveBeenCalled();
      expect(mockEnd).toHaveBeenCalledTimes(1);
    });
  });

  test('getPhotoAfterMoveTo', async () => {
    const basePreviewManager = new BasePreviewManager(mockDeviceInfo);
    const mockGetPhotoFromMachine = jest.spyOn(basePreviewManager, 'getPhotoFromMachine');
    const mockMoveTo = jest.spyOn(basePreviewManager, 'moveTo');

    mockMoveTo.mockResolvedValue(true);
    mockGetPhotoFromMachine.mockResolvedValue('mock-url');

    const res = await basePreviewManager.getPhotoAfterMoveTo(50, 50);

    expect(res).toEqual('mock-url');
    expect(mockMoveTo).toHaveBeenCalledTimes(1);
    expect(mockMoveTo).toHaveBeenCalledWith(50, 50);
    expect(mockGetPhotoFromMachine).toHaveBeenCalledTimes(1);
  });

  describe('test move to & preview move speed', () => {
    const testSets = [
      { expected: 18000, label: 'fast', value: PreviewSpeedLevel.FAST },
      { expected: 14400, label: 'medium', value: PreviewSpeedLevel.MEDIUM },
      { expected: 10800, label: 'slow', value: PreviewSpeedLevel.SLOW },
    ];

    testSets.forEach(({ expected, label, value }) => {
      test(`moveTo ${label}`, async () => {
        mockGetState.mockReturnValue({ 'enable-diode': false });
        mockGetGlobalPreferenceStore.mockReturnValue({
          preview_movement_speed_level: value,
        });

        const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

        mockSelect.mockResolvedValue({ success: true });
        mockGetControl.mockResolvedValue({ getMode: () => '' });
        jest.useFakeTimers();

        const mockSetTimeout = jest.spyOn(global, 'setTimeout');

        mockSetTimeout.mockImplementation((cb) => {
          cb();

          return 0 as unknown as NodeJS.Timeout;
        });

        const p = basePreviewManager.moveTo(50, 50);

        jest.runAllTimers();
        await p;
        expect(mockSelect).toHaveBeenCalledTimes(1);
        expect(mockGetControl).toHaveBeenCalledTimes(1);
        expect(mockEnterRawMode).toHaveBeenCalledTimes(1);
        expect(mockRawMove).toHaveBeenCalledTimes(1);
        expect(mockRawMove).toHaveBeenCalledWith({ f: expected, x: 50, y: 50 });
      });
    });

    test('moveTo with diode', async () => {
      mockGetState.mockReturnValue({ 'enable-diode': true });
      mockGetGlobalPreferenceStore.mockReturnValue({
        preview_movement_speed_level: PreviewSpeedLevel.FAST,
      });
      mockGetAddOnInfo.mockReturnValue({ hybridLaser: true });

      const basePreviewManager = new BasePreviewManager(mockDeviceInfo);

      mockSelect.mockResolvedValue({ success: true });
      mockGetControl.mockResolvedValue({ getMode: () => '' });
      jest.useFakeTimers();

      const mockSetTimeout = jest.spyOn(global, 'setTimeout');

      mockSetTimeout.mockImplementation((cb) => {
        cb();

        return 0 as unknown as NodeJS.Timeout;
      });

      const p = basePreviewManager.moveTo(50, 50);

      jest.runAllTimers();
      await p;
      expect(mockSelect).toHaveBeenCalledTimes(1);
      expect(mockGetControl).toHaveBeenCalledTimes(1);
      expect(mockEnterRawMode).toHaveBeenCalledTimes(1);
      expect(mockRawMove).toHaveBeenCalledTimes(1);
      expect(mockRawMove).toHaveBeenCalledWith({ f: 3600, x: 50, y: 50 });
    });
  });

  describe('previewRegionFromPoints', () => {
    const points = [
      { overlapFlag: 0, point: [10, 10] as [number, number] },
      { overlapFlag: 0, point: [20, 10] as [number, number] },
      { overlapFlag: 0, point: [30, 10] as [number, number] },
    ];
    let manager: BasePreviewManager;
    let mockPreview: jest.Mock;
    let onPreview: (index: number) => void;

    const lastContent = () => mockOpenMessage.mock.calls.at(-1)[0].content;
    const renderLastContent = () => render(<>{lastContent()}</>);

    beforeEach(() => {
      mockEscHandler = null;
      onPreview = () => {};
      useScreenStore.setState({ isMobile: false });
      manager = new BasePreviewManager(mockDeviceInfo);
      mockPreview = jest.fn(async (x: number) => {
        onPreview(points.findIndex(({ point }) => point[0] === x));

        return true;
      });
      manager.preview = mockPreview;
    });

    test('reports two completed photos on a third failure, carries reconnects and resets next region', async () => {
      manager.preview = async () => Boolean(await manager.getPhotoFromMachine());
      mockTakeOnePicture.mockResolvedValue({ imgBlob: 'ok' });
      mockTakeOnePicture
        .mockImplementationOnce(({ onReconnect }) => {
          onReconnect();

          return { imgBlob: 'ok' };
        })
        .mockResolvedValueOnce({ imgBlob: 'ok' })
        .mockRejectedValueOnce(new Error('Camera WS closed'));

      const capture = () => manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points });

      await expect(capture()).rejects.toMatchObject({ report: { captured: 2, reconnects: 1, total: 3 } });
      mockTakeOnePicture.mockRejectedValueOnce(new Error('Camera WS closed'));
      await expect(capture()).rejects.toMatchObject({ report: { captured: 0, reconnects: 0, total: 3 } });
    });

    test('stopping during a failed shot suppresses the transport alert', async () => {
      manager.preview = async () => Boolean(await manager.getPhotoFromMachine());
      mockTakeOnePicture.mockImplementationOnce(() => {
        mockEscHandler?.();
        throw new Error('Camera WS closed');
      });
      await expect(manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points })).resolves.toBe(true);
      expect(mockCloseMessage).toHaveBeenCalledTimes(1);
    });

    test('counts photos from 1 and keeps the message open while capturing', async () => {
      const contents: string[] = [];

      onPreview = () => contents.push(lastContent());

      const res = await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points });

      expect(res).toBe(true);
      expect(contents).toEqual(['Capturing photo 1/3', 'Capturing photo 2/3', 'Capturing photo 3/3']);
      mockOpenMessage.mock.calls.slice(0, 3).forEach(([args]) => expect(args.duration).toBe(0));
      expect(mockOpenMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ content: 'Completed', duration: 3, level: 'success' }),
      );
      expect(mockPreview).toHaveBeenCalledTimes(3);
      expect(mockPreview).toHaveBeenCalledWith(10, 10, { overlapFlag: 0, overlapRatio: 0.05, silent: true });
      expect(mockUnregisterEsc).toHaveBeenCalledTimes(1);
    });

    test('non-stoppable callers get no stop button', async () => {
      onPreview = () => {
        const { container, unmount } = renderLastContent();

        expect(container.querySelector('button')).toBeNull();
        unmount();
      };
      await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points });
      expect.assertions(3);
    });

    test('the stop button stops after the photo in flight', async () => {
      onPreview = (index) => {
        if (index !== 1) return;

        const { unmount } = renderLastContent();

        expect(screen.getByRole('status')).toHaveTextContent('Capturing photo 2/3');
        expect(screen.getByText('Esc')).toBeInTheDocument();
        act(() => fireEvent.click(screen.getByRole('button', { name: 'Stop after this photo' })));
        unmount();

        // the message now says it is stopping, with the button disabled
        renderLastContent();
        expect(screen.getByRole('status')).toHaveTextContent('Stopping after this photo…');
        expect(screen.getByRole('button', { name: 'Stop after this photo' })).toBeDisabled();
      };

      const res = await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points, stoppable: true });

      expect(res).toBe(true);
      expect(mockPreview).toHaveBeenCalledTimes(2);
      expect(mockCloseMessage).toHaveBeenCalledTimes(1);
      expect(mockOpenMessage).not.toHaveBeenCalledWith(expect.objectContaining({ content: 'Completed' }));
      expect(mockUnregisterEsc).toHaveBeenCalledTimes(1);
    });

    test('Esc stops the same way', async () => {
      onPreview = (index) => {
        if (index === 1) mockEscHandler?.();
      };

      const res = await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points, stoppable: true });

      expect(res).toBe(true);
      expect(mockPreview).toHaveBeenCalledTimes(2);
      expect(mockCloseMessage).toHaveBeenCalledTimes(1);
    });

    test('no stop button for a single photo or on mobile no Esc hint', async () => {
      onPreview = () => {
        const { container, unmount } = renderLastContent();

        expect(container.querySelector('button')).toBeNull();
        unmount();
      };
      await manager.previewRegionFromPoints(0, 0, 10, 10, { getPoints: () => points.slice(0, 1), stoppable: true });

      useScreenStore.setState({ isMobile: true });
      onPreview = () => {
        const { unmount } = renderLastContent();

        expect(screen.getByRole('button', { name: 'Stop after this photo' })).toBeInTheDocument();
        expect(screen.queryByText('Esc')).not.toBeInTheDocument();
        unmount();
      };
      await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points, stoppable: true });
    });

    test('closes the message when a photo fails, the preview ends or an error is thrown', async () => {
      mockPreview.mockResolvedValueOnce(false);
      expect(await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points })).toBe(false);
      expect(mockCloseMessage).toHaveBeenCalledTimes(1);

      onPreview = () => {
        (manager as any).ended = true;
      };
      expect(await manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points })).toBe(false);
      expect(mockCloseMessage).toHaveBeenCalledTimes(2);

      (manager as any).ended = false;
      mockPreview.mockRejectedValueOnce(new Error('camera error'));
      await expect(manager.previewRegionFromPoints(0, 0, 30, 10, { getPoints: () => points })).rejects.toThrow(
        'camera error',
      );
      expect(mockCloseMessage).toHaveBeenCalledTimes(3);
      expect(mockUnregisterEsc).toHaveBeenCalledTimes(3);
    });
  });
});
