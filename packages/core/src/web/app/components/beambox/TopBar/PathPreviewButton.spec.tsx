import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';

const checkWebGL = jest.fn();
const isCanvasEmpty = jest.fn();
const mockInner = jest.fn();

jest.mock('@core/helpers/check-webgl', () => checkWebGL);
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => mockInner() }));
jest.mock('@core/helpers/layer/checkContent', () => ({ isCanvasEmpty }));

import PathPreviewButton from './PathPreviewButton';

describe('Design / Preview', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    window.FLUX.version = 'web';
    useScreenStore.setState({ isMobile: false });
    useCanvasStore.getState().setMode(CanvasMode.Draw);
    checkWebGL.mockReturnValue(true);
  });

  it.each([
    [true, true],
    [false, false],
  ])('respects phone and WebGL availability', (isMobile, supported) => {
    useScreenStore.setState({ isMobile });
    checkWebGL.mockReturnValue(supported);

    expect(render(<PathPreviewButton isDeviceConnected />).container).toBeEmptyDOMElement();
  });

  it.each(['web', '1.2.3'])('opens local 3D offline and returns through Design on %s', (version) => {
    window.FLUX.version = version;

    const { getByRole } = render(<PathPreviewButton isDeviceConnected={false} />);
    const design = getByRole('button', { name: 'Design' });
    const preview = getByRole('button', { name: 'Preview' });

    expect(design).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(design);
    expect(isCanvasEmpty).not.toHaveBeenCalled();
    fireEvent.click(preview);
    expect(isCanvasEmpty).toHaveBeenCalledWith();
    expect(preview).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(preview);
    expect(useCanvasStore.getState().mode).toBe(CanvasMode.PathPreview);
    fireEvent.click(design);
    expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
  });

  it('leaves an empty canvas in Design', () => {
    isCanvasEmpty.mockReturnValue(true);

    const { getByRole } = render(<PathPreviewButton isDeviceConnected />);

    fireEvent.click(getByRole('button', { name: 'Preview' }));
    expect(isCanvasEmpty).toHaveBeenCalledTimes(1);
    expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
  });

  it('keeps the device requirement and explanation for path-only documents', async () => {
    mockInner.mockReturnValue(true);

    const { findByRole, getByRole } = render(<PathPreviewButton isDeviceConnected={false} />);
    const preview = getByRole('button', { name: 'Preview' });

    expect(preview).toHaveAttribute('aria-disabled', 'true');
    expect(preview).toHaveAccessibleDescription('No machine found. Check the connection or open "Add Machine…".');
    fireEvent.click(preview);
    expect(await findByRole('tooltip')).toHaveTextContent('No machine found');
    expect(isCanvasEmpty).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
  });
});
