import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

import CanvasControl from './CanvasControl';

jest.mock('@core/app/components/common/ZoomBlock', () => () => <div>MockZoomBlock</div>);
jest.mock('./OpacitySlider', () => () => <div>MockOpacitySlider</div>);
jest.mock('./PreviewSlider', () => () => <div>MockPreviewSlider</div>);
jest.mock('@core/app/components/beambox/InnerEngraving/CanvasControls', () => ({
  ObjectControls: () => <div>MockObjectControls</div>,
  ViewControls: () => <div>MockViewControls</div>,
}));
jest.mock('@core/app/components/beambox/InnerEngraving/viewStore', () => ({
  DEFAULT_VIEW: {},
  getDefaultZoomLevel: () => 1,
  useViewStore: { getState: () => ({}) },
}));
jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn(), zoom: jest.fn() }));

const mockUseInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockUseInnerEngravingActive(),
}));

describe('test CanvasControl', () => {
  beforeEach(() => {
    mockUseInnerEngravingActive.mockReturnValue(false);
    useCameraPreviewStore.setState({ isClean: true, isPreviewMode: false });
  });

  test('plain 2D shows only the zoom control, without a mode picker', () => {
    render(<CanvasControl />);
    expect(screen.getByText('MockZoomBlock')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Choose canvas control/ })).not.toBeInTheDocument();
  });

  test('camera preview shows the picker with Zoom and Exposure and no Estimate time', async () => {
    useCameraPreviewStore.setState({ isClean: false, isPreviewMode: true });

    const { baseElement } = render(<CanvasControl />);

    expect(screen.getByText('MockPreviewSlider')).toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: 'Choose canvas control, Exposure' });

    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      fireEvent.click(trigger);
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const labels = [...baseElement.querySelectorAll('.ant-dropdown-menu-title-content')].map(
      (node) => node.textContent,
    );

    expect(labels).toEqual(['Zoom', 'Exposure']);
    expect(baseElement).not.toHaveTextContent('Estimate time');

    await act(async () => {
      fireEvent.click(screen.getByText('Zoom'));
    });
    expect(screen.getByText('MockZoomBlock')).toBeInTheDocument();
  });

  test('leaving preview returns to opacity, and clearing the preview falls back to zoom', () => {
    useCameraPreviewStore.setState({ isClean: false, isPreviewMode: true });
    render(<CanvasControl />);
    act(() => useCameraPreviewStore.setState({ isPreviewMode: false }));
    expect(screen.getByText('MockOpacitySlider')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose canvas control, Opacity' })).toBeInTheDocument();

    act(() => useCameraPreviewStore.setState({ isClean: true }));
    expect(screen.getByText('MockZoomBlock')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Choose canvas control/ })).not.toBeInTheDocument();
  });

  test('inner engraving keeps the picker', () => {
    mockUseInnerEngravingActive.mockReturnValue(true);
    render(<CanvasControl />);
    expect(screen.getByRole('button', { name: 'Choose canvas control, Zoom' })).toBeInTheDocument();
  });
});
