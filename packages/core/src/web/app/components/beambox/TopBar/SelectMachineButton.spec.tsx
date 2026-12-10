import React, { act } from 'react';

import { fireEvent, render } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockGetIsPreviewMode = jest.fn();
const mockEndPreviewMode = jest.fn();

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  end: () => mockEndPreviewMode(),
  get isPreviewMode() {
    return mockGetIsPreviewMode();
  },
}));

jest.mock('@core/app/contexts/CanvasContext', () => ({
  CanvasContext: React.createContext({
    selectedDevice: null,
  }),
}));

const mockGetMouseMode = jest.fn();
const mockSetMouseMode = jest.fn();

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  getMouseMode: () => mockGetMouseMode(),
  setMouseMode: (mode: string) => mockSetMouseMode(mode),
}));

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args) =>
      mockGetDevice(...args),
);

import SelectMachineButton from './SelectMachineButton';

describe('test SelectMachineButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    useCanvasStore.getState().setMode(CanvasMode.Draw);
    mockGetIsPreviewMode.mockReturnValue(false);
    mockGetDevice.mockResolvedValue({
      device: {
        uuid: '1234',
      },
    });
  });

  test('should render correctly', () => {
    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();
    fireEvent.click(getByRole('button', { name: 'Select a machine' }));
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
  });

  test('mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();

    // the text is hidden on mobile, so the button carries the name itself
    const button = getByRole('button', { name: 'Select a machine' });

    expect(button).toHaveAttribute('title', 'Choose the machine to work with');
    fireEvent.click(button);
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
  });

  test('with device', () => {
    const { container, getByRole } = render(
      <CanvasContext value={{ selectedDevice: { model: 'fbm1', name: 'device name' } } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();

    const button = getByRole('button', { name: 'device name' });

    expect(button).toHaveAttribute('title', 'Current machine: device name (click to switch)');
    fireEvent.click(button);
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
  });

  test('when in pre preview mode', async () => {
    mockGetMouseMode.mockReturnValue('pre_preview');

    const { container } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    await act(() => fireEvent.click(container.querySelector('button[class*="button"]')));
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(0);
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
  });

  test('when is preview mode', async () => {
    mockGetIsPreviewMode.mockReturnValue(true);

    const { container } = render(
      <CanvasContext value={{ selectedDevice: null } as any}>
        <SelectMachineButton />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();
    await act(() => fireEvent.click(container.querySelector('button[class*="button"]')));
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
  });
});
