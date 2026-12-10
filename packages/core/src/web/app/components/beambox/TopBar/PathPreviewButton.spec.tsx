import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';

const checkWebGL = jest.fn();

jest.mock('@core/helpers/check-webgl', () => checkWebGL);

const isCanvasEmpty = jest.fn();

jest.mock('@core/helpers/layer/checkContent', () => ({
  isCanvasEmpty,
}));

const clearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection,
}));

import PathPreviewButton from './PathPreviewButton';

describe('test PathPreviewButton', () => {
  beforeEach(() => {
    useCanvasStore.getState().setMode(CanvasMode.PathPreview);
  });

  test('no WebGL', () => {
    checkWebGL.mockReturnValue(false);

    const { container } = render(<PathPreviewButton isDeviceConnected />);

    expect(container).toMatchSnapshot();
  });

  test('mobile renders nothing, even without a machine on web', () => {
    window.FLUX.version = 'web';
    checkWebGL.mockReturnValue(true);
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<PathPreviewButton isDeviceConnected={false} />);

    expect(container).toBeEmptyDOMElement();
    useScreenStore.setState({ isMobile: false });
  });

  describe('has WebGL', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      checkWebGL.mockReturnValue(true);
      useCanvasStore.getState().setMode(CanvasMode.PathPreview);
    });

    test('no devices connected in web version', () => {
      window.FLUX.version = 'web';
      checkWebGL.mockReturnValue(true);

      const { container } = render(<PathPreviewButton isDeviceConnected={false} />);

      expect(container).toMatchSnapshot();
    });

    test('no devices connected in web version: says why and ignores clicks', async () => {
      window.FLUX.version = 'web';
      useCanvasStore.getState().setMode(CanvasMode.Draw);
      isCanvasEmpty.mockReturnValue(false);

      const onTopBarClick = jest.fn();
      const { findByRole, getByRole } = render(
        <div onClick={onTopBarClick}>
          <PathPreviewButton isDeviceConnected={false} />
        </div>,
      );
      const button = getByRole('button', { name: 'Path Preview' });

      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toHaveAttribute('title');
      expect(button).toHaveAccessibleDescription(
        'No machine found. Check the connection or open Add or Set Up a Machine.',
      );
      fireEvent.click(button);
      expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
      expect(clearSelection).not.toHaveBeenCalled();
      expect(isCanvasEmpty).not.toHaveBeenCalled();
      expect(onTopBarClick).not.toHaveBeenCalled();
      // the tap shows the action and the reason
      expect(await findByRole('tooltip')).toHaveTextContent(
        'Path PreviewNo machine found. Check the connection or open Add or Set Up a Machine.',
      );
    });

    test('no devices connected in desktop version', () => {
      window.FLUX.version = '1.2.3';

      const { container, getByRole } = render(<PathPreviewButton isDeviceConnected={false} />);

      expect(container).toMatchSnapshot();
      // the desktop app is never disabled
      expect(getByRole('button', { name: 'Path Preview' })).not.toHaveAttribute('aria-disabled');
    });

    describe('has devices connected', () => {
      beforeEach(() => {
        jest.resetAllMocks();
        useCanvasStore.getState().setMode(CanvasMode.PathPreview);
      });

      test('is path previewing', () => {
        checkWebGL.mockReturnValue(true);

        const { container } = render(<PathPreviewButton isDeviceConnected />);

        fireEvent.click(container.querySelector('button[class*="button"]')!);
        expect(clearSelection).not.toHaveBeenCalled();
        // a second click leaves the preview
        expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
      });

      describe('is not path previewing', () => {
        beforeEach(() => {
          jest.resetAllMocks();
          useCanvasStore.getState().setMode(CanvasMode.Draw);
        });

        test('with empty canvas', () => {
          checkWebGL.mockReturnValue(true);
          isCanvasEmpty.mockReturnValue(true);

          const { container } = render(<PathPreviewButton isDeviceConnected />);

          fireEvent.click(container.querySelector('button[class*="button"]')!);
          expect(isCanvasEmpty).toHaveBeenCalledTimes(1);
          expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
        });

        test('with non-empty canvas', () => {
          checkWebGL.mockReturnValue(true);
          isCanvasEmpty.mockReturnValue(false);

          const { container } = render(<PathPreviewButton isDeviceConnected />);

          fireEvent.click(container.querySelector('button[class*="button"]')!);
          expect(isCanvasEmpty).toHaveBeenCalledTimes(1);
          expect(clearSelection).toHaveBeenCalledTimes(1);
          expect(useCanvasStore.getState().mode).toBe(CanvasMode.PathPreview);
        });
      });
    });
  });
});
